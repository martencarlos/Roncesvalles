export const dynamic = 'force-dynamic';
// src/app/api/bookings/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import type { MealType } from '@/models/Booking';
import {
  completePastPendingBookings,
  createBooking,
  findBookingsBySlot,
  listBookings,
  type BookingFilters,
} from '@/lib/repositories/bookings';
import { findBlockingDate } from '@/lib/repositories/blocked-dates';
import { createActivityLog } from '@/lib/repositories/activity-logs';
import { findUserById } from '@/lib/repositories/users';
import { isUniqueViolation } from '@/lib/postgres';
import { sendPushToConserje } from '@/lib/push-service';
import { isOffSeason } from '@/lib/export-utils';
import { isBookingDayInPast, isStaffRole } from '@/lib/booking-policy';
import { formatActivityDate } from '@/lib/activity-format';

const MAX_PEOPLE_PER_TABLE = 8;

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session || !session.user) {
      return NextResponse.json(
        { error: "Unauthorized - No valid session" },
        { status: 401 }
      );
    }
    
    const currentUser = session.user;
    
    const url = new URL(req.url);
    const dateParam = url.searchParams.get('date');
    const mealTypeParam = url.searchParams.get('mealType');
    const apartmentParam = url.searchParams.get('apartment');
    const availabilityCheck = url.searchParams.get('availabilityCheck');
    const forCalendar = url.searchParams.get('forCalendar');
    
    const filters: BookingFilters = {};
    
    // Robust Date Range Query
    if (dateParam) {
      const targetDate = new Date(dateParam);
      
      const startOfDay = new Date(targetDate);
      startOfDay.setHours(0, 0, 0, 0);
      
      const endOfDay = new Date(targetDate);
      endOfDay.setHours(23, 59, 59, 999);
      
      filters.dateStart = startOfDay;
      filters.dateEnd = endOfDay;
    }
    
    if (mealTypeParam && (mealTypeParam === 'lunch' || mealTypeParam === 'dinner')) {
      filters.mealType = mealTypeParam;
    }
    
    // Permissions & Filters
    if (forCalendar === 'true' || (dateParam && mealTypeParam && availabilityCheck === 'true')) {
      // Return all bookings for availability checks/calendar
    } else if (dateParam && mealTypeParam) {
      // Return all bookings for specific date view
    } else {
      // Default: filter by user unless param provided (for admins)
      if (currentUser.role === 'user') {
        filters.apartmentNumber = currentUser.apartmentNumber;
      } else if (apartmentParam && !isNaN(parseInt(apartmentParam))) {
        filters.apartmentNumber = parseInt(apartmentParam);
      }
    }
    
    // Auto-complete past pending bookings before returning results
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    await completePastPendingBookings(startOfToday);

    const bookings = await listBookings(filters);
    
    // SECURITY FILTER: Hide internalNotes for regular users
    if (currentUser.role === 'user') {
      const sanitizedBookings = bookings.map((b) => {
        const bookingObj = { ...b };
        delete bookingObj.internalNotes; // Remove internal notes
        return bookingObj;
      });
      return NextResponse.json(sanitizedBookings);
    }

    return NextResponse.json(bookings);
  } catch (error) {
    console.error('GET /api/bookings error:', error);
    return NextResponse.json(
      { error: 'Error al obtener las reservas' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    
    const currentUser = session.user;
    const isResident = currentUser.role === 'user';

    // Residents and staff (on behalf of any apartment) can create bookings.
    if (!isResident && !isStaffRole(currentUser.role)) {
      return NextResponse.json({ error: "No permission" }, { status: 403 });
    }
    
    const body = await req.json();

    const apartmentNumber = Number(body.apartmentNumber);
    if (!Number.isInteger(apartmentNumber) || apartmentNumber < 1 || apartmentNumber > 48) {
      return NextResponse.json(
        { error: "Validación", message: "El número de apartamento debe estar entre 1 y 48." },
        { status: 400 }
      );
    }

    if (isResident && apartmentNumber !== currentUser.apartmentNumber) {
      return NextResponse.json({ error: "Only your own apt" }, { status: 403 });
    }
    
    const requestedTables = Array.isArray(body.tables) ? body.tables : [];
    const numberOfPeople = Number(body.numberOfPeople);
    const maxPeopleAllowed = requestedTables.length * MAX_PEOPLE_PER_TABLE;

    if (requestedTables.length === 0) {
      return NextResponse.json(
        { error: "Validación", message: "Debe seleccionar al menos una mesa." },
        { status: 400 }
      );
    }

    if (!Number.isInteger(numberOfPeople) || numberOfPeople < 1) {
      return NextResponse.json(
        { error: "Validación", message: "El número de personas debe ser un entero mayor que 0." },
        { status: 400 }
      );
    }

    if (numberOfPeople > maxPeopleAllowed) {
      return NextResponse.json(
        {
          error: "Validación",
          message: `El máximo permitido es ${maxPeopleAllowed} persona(s) para ${requestedTables.length} mesa(s).`,
        },
        { status: 400 }
      );
    }

    // Date Setup
    const bookingDate = new Date(body.date);
    if (Number.isNaN(bookingDate.getTime())) {
      return NextResponse.json(
        { error: "Validación", message: "La fecha de la reserva no es válida." },
        { status: 400 }
      );
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const bookingIsInPast = isBookingDayInPast(bookingDate);

    if (isResident && bookingIsInPast) {
      return NextResponse.json(
        {
          error: "No permitido",
          message: "Los residentes no pueden reservar en fechas pasadas.",
        },
        { status: 403 }
      );
    }

    const startOfDay = new Date(bookingDate);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(bookingDate);
    endOfDay.setHours(23, 59, 59, 999);

    // --- BLOCKED DATE CHECK ---
    const dateBlock = await findBlockingDate(startOfDay, endOfDay, body.mealType);
    if (dateBlock) {
      return NextResponse.json(
        {
          error: "Fecha bloqueada",
          message: `Esta fecha está reservada para ${dateBlock.reason}. No es posible realizar reservas de ${body.mealType === "lunch" ? "comida" : "cena"} en esta fecha.`,
        },
        { status: 409 }
      );
    }
    // --- END BLOCKED DATE CHECK ---

    // Fetch Existing Bookings for conflict check
    const existingBookings = await findBookingsBySlot(
      startOfDay,
      endOfDay,
      body.mealType as MealType
    );
    
    // 1. Table Conflict Check
    const bookedTables = existingBookings.flatMap((booking) => booking.tables);
    const conflictingTables = requestedTables.filter((table: number) => bookedTables.includes(table));
    
    if (conflictingTables.length > 0) {
      return NextResponse.json(
        { 
          error: 'Conflicto de reserva', 
          message: `Las mesas ${conflictingTables.join(', ')} ya están reservadas.` 
        },
        { status: 409 }
      );
    }

    // 2. Oven Conflict Check (Checking against existing bookings)
    // Note: We'll re-check if oven is allowed based on day-of-week below
    if (body.reservaHorno) {
      const ovenAlreadyBooked = existingBookings.some((booking) => booking.reservaHorno);
      if (ovenAlreadyBooked) {
        return NextResponse.json(
          { 
            error: 'Conflicto de recursos', 
            message: 'El horno ya está reservado para este turno por otro usuario.' 
          },
          { status: 409 }
        );
      }
    }

    // --- CONCIERGE & CLEANING LOGIC ---
    const compareDate = new Date(bookingDate);
    compareDate.setHours(0, 0, 0, 0);
    
    // A. Notice Period (< 5 days)
    const daysDifference = Math.floor((compareDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    const isShortNotice = daysDifference <= 4;

    // B. Concierge Rest Days (Tuesday=2, Wednesday=3)
    const dayOfWeek = compareDate.getDay();
    const isConciergeRestDay = dayOfWeek === 2 || dayOfWeek === 3;

    // C. Determine Flags
    // No cleaning (No Concierge) if short notice OR rest day OR off season OR manually set
    const noCleaningService = isShortNotice || isConciergeRestDay || isOffSeason(bookingDate) || Boolean(body.noCleaningService);
    
    // Fire preparation: Disabled if Short Notice OR Rest Days OR Off Season (User must do it / No Concierge)
    const prepararFuego = (isConciergeRestDay || isShortNotice || isOffSeason(bookingDate)) ? false : Boolean(body.prepararFuego);
    
    // Oven allowed even on rest days/short notice (unless conflict above caught it)
    const reservaHorno = Boolean(body.reservaHorno);
    
    // -------------------------------------
    
    const bookingData = {
      apartmentNumber,
      date: bookingDate,
      mealType: body.mealType as MealType,
      numberOfPeople,
      tables: requestedTables,
      prepararFuego: prepararFuego,
      reservaHorno: reservaHorno,
      // Staff backfilling a booking for a past day are recording it for
      // billing; it is already completed, not an upcoming pending booking.
      status: bookingIsInPast ? 'completed' : body.status || 'pending',
      userId: currentUser.id, 
      noCleaningService: noCleaningService,
      // Internal notes are not set during user creation
    };
    
    const newBooking = await createBooking(bookingData);
    
    // Activity Logging
    const user = await findUserById(currentUser.id);
    let additionalDetails = '';
    if (prepararFuego) additionalDetails += ' con preparación de fuego';
    if (reservaHorno) additionalDetails += ' y reserva de horno';
    if (noCleaningService) {
        additionalDetails += additionalDetails ? ' y' : ' con';
        if (isConciergeRestDay) {
          additionalDetails += ' aviso de sin conserje (descanso)';
        } else if (isShortNotice) {
          additionalDetails += ' aviso de sin conserje (antelación)';
        }
    }
    
    const staffRoleLabel =
      currentUser.role === 'it_admin'
        ? 'Admin IT'
        : currentUser.role === 'admin'
          ? 'Administrador'
          : currentUser.role === 'conserje'
            ? 'Conserje'
            : '';
    const userRole = isStaffRole(currentUser.role) ? ` (${staffRoleLabel})` : '';
    await createActivityLog({
      action: 'create',
      apartmentNumber,
      userId: currentUser.id,
      details: `${user ? user.name : 'Usuario'}${userRole} ha reservado para Apto. #${apartmentNumber} las mesas ${requestedTables.join(', ')} para ${body.mealType === 'lunch' ? 'comida' : 'cena'} el ${formatActivityDate(body.date)}${additionalDetails}`,
    });

    // Notify conserje via push when a booking requires concierge service
    if (!noCleaningService) {
      const fechaStr = new Date(body.date).toLocaleDateString('es-ES', {
        day: 'numeric',
        month: 'numeric',
        year: 'numeric',
      });
      const mealLabel = body.mealType === 'lunch' ? 'comida' : 'cena';
      const fuegoLabel = prepararFuego ? ' · con fuego' : '';
      sendPushToConserje({
        title: '🔔 Nueva reserva con conserjería',
        body: `Apto #${apartmentNumber} · ${mealLabel} · ${fechaStr}${fuegoLabel}`,
        tag: `concierge-service-${Date.now()}`,
      }).catch(console.error);
    }

    return NextResponse.json(newBooking, { status: 201 });

  } catch (error) {
    console.error('POST error:', error);
    if (error instanceof Error && error.name === 'ValidationError') {
      return NextResponse.json({ error: 'Validación', details: error.message }, { status: 400 });
    }
    if (isUniqueViolation(error)) {
      return NextResponse.json(
        { error: 'Conflicto de reserva', message: 'Las mesas o el horno ya están reservados para este turno.' },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: 'Error al crear la reserva' }, { status: 500 });
  }
}
