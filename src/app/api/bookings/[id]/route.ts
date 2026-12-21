export const dynamic = 'force-dynamic';
// src/app/api/bookings/[id]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import type { MealType } from "@/models/Booking";
import {
  deleteBooking,
  findBookingById,
  findBookingsBySlot,
  updateBooking,
  type BookingUpdate,
} from "@/lib/repositories/bookings";
import { createActivityLog } from "@/lib/repositories/activity-logs";
import { findUserById } from "@/lib/repositories/users";
import { isUniqueViolation } from "@/lib/postgres";
import { sendPushToConserje } from "@/lib/push-service";
import { isOffSeason } from "@/lib/export-utils";
import { isBookingDayInPast } from "@/lib/booking-policy";

const MAX_PEOPLE_PER_TABLE = 8;

function normalizeCleaningHours(value: unknown): number | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;

  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error("Las horas de limpieza deben ser un número igual o mayor que 0.");
  }

  return parsed;
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const currentUser = session.user;

    const booking = await findBookingById(params.id);
    if (!booking)
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });

    if (
      currentUser.role === "user" &&
      booking.apartmentNumber !== currentUser.apartmentNumber
    ) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    // Hide internalNotes for regular users
    if (currentUser.role === "user") {
      const bookingObj = { ...booking };
      delete bookingObj.internalNotes;
      return NextResponse.json(bookingObj);
    }

    return NextResponse.json(booking);
  } catch (error) {
    console.error(`GET error:`, error);
    return NextResponse.json(
      { error: "Failed to fetch booking" },
      { status: 500 }
    );
  }
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const currentUser = session.user;

    // Regular admin is read-only
    if (currentUser.role === "admin")
      return NextResponse.json({ error: "No permission" }, { status: 403 });

    const body = await req.json();
    const bookingId = params.id;

    const originalBooking = await findBookingById(bookingId);
    if (!originalBooking)
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });

    // --- SPECIAL LOGIC FOR CONSERJE ---
    if (currentUser.role === "conserje") {
      let cleaningHours: number | null | undefined;
      try {
        cleaningHours = normalizeCleaningHours(body.cleaningHours);
      } catch (error) {
        return NextResponse.json(
          {
            error: "Validación",
            message: error instanceof Error ? error.message : String(error),
          },
          { status: 400 }
        );
      }

      const conserjeUpdateData: { internalNotes?: string; cleaningHours?: number | null } = {};

      if (body.internalNotes !== undefined) {
        conserjeUpdateData.internalNotes = body.internalNotes;
      }

      if (body.cleaningHours !== undefined) {
        conserjeUpdateData.cleaningHours = originalBooking.noCleaningService
          ? cleaningHours ?? null
          : null;
      }

      const updatedBooking = await updateBooking(bookingId, conserjeUpdateData);

      const user = await findUserById(currentUser.id);
      const updatedFields: string[] = [];
      if (body.internalNotes !== undefined) updatedFields.push("nota interna");
      if (body.cleaningHours !== undefined) updatedFields.push("horas de limpieza");

      await createActivityLog({
        action: "update",
        apartmentNumber: originalBooking.apartmentNumber,
        userId: currentUser.id,
        details: `Conserje ${
          user ? user.name : "Usuario"
        } actualizó ${updatedFields.join(" y ") || "reserva"} en reserva Apto #${
          originalBooking.apartmentNumber
        }`,
      });

      return NextResponse.json(updatedBooking);
    }

    // --- LOGIC FOR IT_ADMIN & USER ---

    if (
      currentUser.role === "user" &&
      originalBooking.apartmentNumber !== currentUser.apartmentNumber
    )
      return NextResponse.json({ error: "No permission" }, { status: 403 });
    if (currentUser.role === "user" && originalBooking.status === "completed") {
      // Users can only update numberOfPeople on completed bookings
      const allowedKeys = new Set(["numberOfPeople"]);
      const bodyKeys = Object.keys(body).filter(k => body[k] !== undefined);
      const hasDisallowedKeys = bodyKeys.some(k => !allowedKeys.has(k));
      if (hasDisallowedKeys) {
        return NextResponse.json(
          { error: "Cannot modify completed booking except numberOfPeople" },
          { status: 403 }
        );
      }

      const updatedPeople = Number(body.numberOfPeople);
      const maxPeopleAllowed = originalBooking.tables.length * MAX_PEOPLE_PER_TABLE;
      if (!Number.isInteger(updatedPeople) || updatedPeople < 1) {
        return NextResponse.json(
          { error: "Validación", message: "El número de personas debe ser un entero mayor que 0." },
          { status: 400 }
        );
      }
      if (updatedPeople > maxPeopleAllowed) {
        return NextResponse.json(
          {
            error: "Validación",
            message: `El máximo permitido es ${maxPeopleAllowed} persona(s) para ${originalBooking.tables.length} mesa(s).`,
          },
          { status: 400 }
        );
      }

      const updatedBooking = await updateBooking(bookingId, { numberOfPeople: updatedPeople });
      const user = await findUserById(currentUser.id);
      await createActivityLog({
        action: "update",
        apartmentNumber: originalBooking.apartmentNumber,
        userId: currentUser.id,
        details: `${user ? user.name : "Usuario"} actualizó asistentes de reserva Apto #${originalBooking.apartmentNumber} a ${body.numberOfPeople}`,
      });
      return NextResponse.json(updatedBooking);
    }

    // Determine Effective Values (New or Keep Original)
    const effectiveDate = body.date
      ? new Date(body.date)
      : new Date(originalBooking.date);
    if (Number.isNaN(effectiveDate.getTime())) {
      return NextResponse.json(
        { error: "Validación", message: "La fecha de la reserva no es válida." },
        { status: 400 }
      );
    }

    const bookingDayIsInPast = isBookingDayInPast(effectiveDate);
    if (currentUser.role === "user" && bookingDayIsInPast) {
      return NextResponse.json(
        {
          error: "No permitido",
          message: "Los residentes no pueden reservar en fechas pasadas.",
        },
        { status: 403 }
      );
    }

    const checkMealType = body.mealType || originalBooking.mealType;
    const requestedTables = body.tables || originalBooking.tables;
    const effectiveNumberOfPeople =
      body.numberOfPeople !== undefined
        ? Number(body.numberOfPeople)
        : Number(originalBooking.numberOfPeople);
    const maxPeopleAllowed = requestedTables.length * MAX_PEOPLE_PER_TABLE;

    if (!Array.isArray(requestedTables) || requestedTables.length === 0) {
      return NextResponse.json(
        { error: "Validación", message: "Debe seleccionar al menos una mesa." },
        { status: 400 }
      );
    }
    if (!Number.isInteger(effectiveNumberOfPeople) || effectiveNumberOfPeople < 1) {
      return NextResponse.json(
        { error: "Validación", message: "El número de personas debe ser un entero mayor que 0." },
        { status: 400 }
      );
    }
    if (effectiveNumberOfPeople > maxPeopleAllowed) {
      return NextResponse.json(
        {
          error: "Validación",
          message: `El máximo permitido es ${maxPeopleAllowed} persona(s) para ${requestedTables.length} mesa(s).`,
        },
        { status: 400 }
      );
    }
    
    // Oven logic: take body value, or original if undefined. 
    // Validation for availability happens in Conflict Check later.
    const wantsOven =
      body.reservaHorno !== undefined
        ? Boolean(body.reservaHorno)
        : originalBooking.reservaHorno;

    // --- CLEANING & CONCIERGE LOGIC ---
    let noCleaningService = originalBooking.noCleaningService;
    let prepararFuego =
      body.prepararFuego !== undefined
        ? Boolean(body.prepararFuego)
        : originalBooking.prepararFuego;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const compareDate = new Date(effectiveDate);
    compareDate.setHours(0, 0, 0, 0);

    const dayOfWeek = compareDate.getDay();
    const isConciergeRestDay = dayOfWeek === 2 || dayOfWeek === 3; // Tue/Wed
    const daysDifference = Math.floor(
      (compareDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
    );
    const isShortNotice = daysDifference <= 4;
    const isOffSeasonDate = isOffSeason(compareDate);

    // Check if the date or meal type actually changed
    const dateHasChanged = body.date && new Date(body.date).getTime() !== new Date(originalBooking.date).getTime();
    const mealTypeHasChanged = body.mealType && body.mealType !== originalBooking.mealType;

    // Recalculate if date OR meal type changed OR enforce strict rules on existing date
    if (dateHasChanged || mealTypeHasChanged) {
      // If date or meal type changed, re-evaluate short notice based on *today*
      noCleaningService = isShortNotice || isConciergeRestDay;
    } else {
      // If date remains the same, PRESERVE original short-notice status
      // (User shouldn't lose cleaning service just because they edited the booking late)
      // However, Concierge Rest Days (Tue/Wed) always override
      if (isConciergeRestDay) {
        noCleaningService = true;
      } else {
        noCleaningService = originalBooking.noCleaningService;
      }
    }

    // Off season always forces No Concierge, regardless of the preserve-original logic above
    if (isOffSeasonDate) {
      noCleaningService = true;
    }

    // Force disable FIRE on rest days OR off season OR short notice (if date or meal type changed)
    // If neither changed, fire logic should also respect original timing context unless it's a rest day or off season
    if (isConciergeRestDay || isOffSeasonDate) {
      prepararFuego = false;
    } else if ((dateHasChanged || mealTypeHasChanged) && isShortNotice) {
      prepararFuego = false;
    }
    // Note: If date didn't change, we allow 'prepararFuego' to stay true if it was originally allowed
    // ----------------------------------

    // --- CONFLICT CHECKS ---
    // If anything relevant changed, check conflicts
    if (
      body.date ||
      body.mealType ||
      body.tables ||
      body.reservaHorno !== undefined
    ) {
      const checkDate = new Date(effectiveDate);
      const startOfDay = new Date(checkDate);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(checkDate);
      endOfDay.setHours(23, 59, 59, 999);

      // Find OTHER bookings for this slot
      const existingBookings = await findBookingsBySlot(
        startOfDay,
        endOfDay,
        checkMealType,
        bookingId
      );

      // 1. Table Conflict
      const bookedTables = existingBookings.flatMap(
        (booking) => booking.tables
      );
      const conflictingTables = requestedTables.filter((table: number) =>
        bookedTables.includes(table)
      );

      if (conflictingTables.length > 0) {
        return NextResponse.json(
          {
            error: "Booking conflict",
            message: `Tables occupied: ${conflictingTables.join(", ")}`,
          },
          { status: 409 }
        );
      }

      // 2. Oven Conflict (only if allowed/wantsOven)
      if (wantsOven) {
        const ovenTaken = existingBookings.some((b) => b.reservaHorno);
        if (ovenTaken) {
          return NextResponse.json(
            {
              error: "Conflict",
              message: "El horno ya está reservado por otro usuario.",
            },
            { status: 409 }
          );
        }
      }
    }

    if (currentUser.role === "user")
      body.apartmentNumber = currentUser.apartmentNumber;

    let normalizedCleaningHours: number | null | undefined;
    try {
      normalizedCleaningHours = normalizeCleaningHours(body.cleaningHours);
    } catch (error) {
      return NextResponse.json(
        {
          error: "Validación",
          message: error instanceof Error ? error.message : String(error),
        },
        { status: 400 }
      );
    }

    const updateData: BookingUpdate & { date: Date; mealType: MealType } = {
      apartmentNumber: body.apartmentNumber ?? originalBooking.apartmentNumber,
      date: effectiveDate,
      mealType: checkMealType,
      numberOfPeople: effectiveNumberOfPeople,
      tables: requestedTables,
      prepararFuego: prepararFuego,
      reservaHorno: wantsOven,
      // Moving a pending booking to a past day is a staff backfill; it is
      // already completed, not an upcoming pending booking.
      status:
        body.status ||
        (bookingDayIsInPast && originalBooking.status === "pending"
          ? "completed"
          : originalBooking.status),
      userId: currentUser.id,
      noCleaningService: noCleaningService,
      cleaningHours: noCleaningService
        ? normalizedCleaningHours !== undefined
          ? normalizedCleaningHours
          : originalBooking.cleaningHours ?? null
        : null,
    };

    // Allow IT Admin to update internal notes as well
    if (currentUser.role === "it_admin" && body.internalNotes !== undefined) {
      updateData.internalNotes = body.internalNotes;
    }

    const updatedBooking = await updateBooking(bookingId, updateData);

    // Logging
    const user = await findUserById(currentUser.id);
    const changeParts: string[] = [];

    if (dateHasChanged) {
      changeParts.push(`fecha: ${new Date(originalBooking.date).toLocaleDateString('es-ES')} → ${new Date(updateData.date).toLocaleDateString('es-ES')}`);
    }
    if (mealTypeHasChanged) {
      const fromMeal = originalBooking.mealType === 'lunch' ? 'comida' : 'cena';
      const toMeal = checkMealType === 'lunch' ? 'comida' : 'cena';
      changeParts.push(`turno: ${fromMeal} → ${toMeal}`);
    }
    const fireHasChangedLog = prepararFuego !== originalBooking.prepararFuego;
    if (fireHasChangedLog) {
      changeParts.push(prepararFuego ? '+fuego' : '-fuego');
    }
    const ovenHasChanged = wantsOven !== originalBooking.reservaHorno;
    if (ovenHasChanged) {
      changeParts.push(wantsOven ? '+horno' : '-horno');
    }
    if (noCleaningService !== originalBooking.noCleaningService || (noCleaningService && body.date)) {
      changeParts.push(noCleaningService ? 'sin conserje' : 'con conserje');
    }
    const changesSummary = changeParts.length > 0 ? ` [${changeParts.join(', ')}]` : '';

    const userRole =
      currentUser.role !== "user"
        ? ` (${currentUser.role === "it_admin" ? "Admin IT" : ""})`
        : "";
    await createActivityLog({
      action: "update",
      apartmentNumber: updateData.apartmentNumber,
      userId: currentUser.id,
      details: `${
        user ? user.name : "Usuario"
      }${userRole} modificó reserva Apto #${
        updateData.apartmentNumber
      }: ${new Date(updateData.date).toLocaleDateString('es-ES')}${changesSummary}`,
    });

    // Notify conserje when a booking with concierge service has relevant changes
    const fireHasChanged = prepararFuego !== originalBooking.prepararFuego;
    const conciergeServiceLost = noCleaningService && !originalBooking.noCleaningService;
    const conciergeServiceGained = !noCleaningService && originalBooking.noCleaningService;
    const relevantFieldChanged = dateHasChanged || mealTypeHasChanged || fireHasChanged;

    const fmtDate = (d: Date) => new Date(d).toLocaleDateString('es-ES', { day: 'numeric', month: 'numeric' });
    const fmtMeal = (m: string) => m === 'lunch' ? 'comida' : 'cena';

    if (!noCleaningService && relevantFieldChanged) {
      // Build a diff-style body showing what changed
      const parts: string[] = [`Apto #${updateData.apartmentNumber}`];

      if (dateHasChanged && mealTypeHasChanged) {
        parts.push(`${fmtDate(originalBooking.date)} ${fmtMeal(originalBooking.mealType)} → ${fmtDate(updateData.date)} ${fmtMeal(checkMealType)}`);
      } else if (dateHasChanged) {
        parts.push(`${fmtMeal(checkMealType)} · ${fmtDate(originalBooking.date)} → ${fmtDate(updateData.date)}`);
      } else if (mealTypeHasChanged) {
        parts.push(`${fmtDate(updateData.date)} · ${fmtMeal(originalBooking.mealType)} → ${fmtMeal(checkMealType)}`);
      } else {
        parts.push(`${fmtMeal(checkMealType)} · ${fmtDate(updateData.date)}`);
      }

      if (fireHasChanged) parts.push(prepararFuego ? '+fuego' : '-fuego');

      sendPushToConserje({
        title: '✏️ Reserva modificada con conserjería',
        body: parts.join(' · '),
        tag: `concierge-service-${Date.now()}`,
      }).catch(console.error);
    } else if (conciergeServiceLost) {
      const originalMealLabel = fmtMeal(originalBooking.mealType);
      const originalDateStr = fmtDate(originalBooking.date);
      const fuegoLostLabel = originalBooking.prepararFuego ? ' · -fuego' : '';
      sendPushToConserje({
        title: '❌ Reserva pierde conserjería',
        body: `Apto #${updateData.apartmentNumber} · ${originalMealLabel} · ${originalDateStr} → ${fmtDate(updateData.date)}${fuegoLostLabel}`,
        tag: `concierge-service-${Date.now()}`,
      }).catch(console.error);
    } else if (conciergeServiceGained) {
      const parts: string[] = [`Apto #${updateData.apartmentNumber}`];

      if (dateHasChanged && mealTypeHasChanged) {
        parts.push(`${fmtDate(originalBooking.date)} ${fmtMeal(originalBooking.mealType)} → ${fmtDate(updateData.date)} ${fmtMeal(checkMealType)}`);
      } else if (dateHasChanged) {
        parts.push(`${fmtMeal(checkMealType)} · ${fmtDate(originalBooking.date)} → ${fmtDate(updateData.date)}`);
      } else if (mealTypeHasChanged) {
        parts.push(`${fmtDate(updateData.date)} · ${fmtMeal(originalBooking.mealType)} → ${fmtMeal(checkMealType)}`);
      } else {
        parts.push(`${fmtMeal(checkMealType)} · ${fmtDate(updateData.date)}`);
      }

      if (fireHasChanged && prepararFuego) parts.push('+fuego');

      sendPushToConserje({
        title: '✅ Reserva gana conserjería',
        body: parts.join(' · '),
        tag: `concierge-service-${Date.now()}`,
      }).catch(console.error);
    }

    return NextResponse.json(updatedBooking);
  } catch (error) {
    console.error(`PUT error:`, error);
    if (error instanceof Error && error.name === "ValidationError")
      return NextResponse.json(
        { error: "Validation", details: error.message },
        { status: 400 }
      );
    if (isUniqueViolation(error))
      return NextResponse.json(
        { error: "Booking conflict", message: "Las mesas o el horno ya están reservados para este turno." },
        { status: 409 }
      );
    return NextResponse.json({ error: "Failed update" }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const currentUser = session.user;

    if (currentUser.role === "admin" || currentUser.role === "conserje")
      return NextResponse.json({ error: "No permission" }, { status: 403 });

    const bookingId = params.id;
    const booking = await findBookingById(bookingId);

    if (!booking)
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });

    if (
      currentUser.role === "user" &&
      booking.apartmentNumber !== currentUser.apartmentNumber
    ) {
      return NextResponse.json({ error: "No permission" }, { status: 403 });
    }

    if (currentUser.role === "user" && booking.status === "completed") {
      return NextResponse.json(
        { error: "Cannot delete completed" },
        { status: 403 }
      );
    }

    const user = await findUserById(currentUser.id);
    const userRole =
      currentUser.role !== "user"
        ? ` (${currentUser.role === "it_admin" ? "Admin IT" : ""})`
        : "";

    let additionalDetails = "";
    if (booking.prepararFuego) additionalDetails += " con preparación de fuego";
    if (booking.reservaHorno)
      additionalDetails += additionalDetails ? " y" : " con";
    additionalDetails += " reserva de horno";

    await deleteBooking(bookingId);

    if (!booking.noCleaningService) {
      const fechaStr = new Date(booking.date).toLocaleDateString("es-ES", {
        weekday: "long",
        day: "numeric",
        month: "long",
      });
      const mealLabel = booking.mealType === "lunch" ? "comida" : "cena";
      const fuegoLabel = booking.prepararFuego ? " · con fuego" : "";
      sendPushToConserje({
        title: "❌ Reserva con conserjería cancelada",
        body: `Apto #${booking.apartmentNumber} · ${mealLabel} · ${fechaStr}${fuegoLabel}`,
        tag: `concierge-service-${Date.now()}`,
      }).catch(console.error);
    }

    await createActivityLog({
      action: "delete",
      apartmentNumber: booking.apartmentNumber,
      userId: currentUser.id,
      details: `${
        user ? user.name : "Usuario"
      }${userRole} canceló reserva Apto #${booking.apartmentNumber} para ${
        booking.mealType === "lunch" ? "comida" : "cena"
      } el ${new Date(booking.date).toLocaleDateString(
        "es-ES"
      )} ${additionalDetails}`,
    });

    return NextResponse.json({ message: "Booking deleted successfully" });
  } catch (error) {
    console.error(`DELETE error:`, error);
    return NextResponse.json(
      { error: "Failed to delete booking" },
      { status: 500 }
    );
  }
}
