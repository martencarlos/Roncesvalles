export const dynamic = 'force-dynamic';
// src/app/api/feedback/[id]/route.ts
import { NextRequest, NextResponse } from 'next/server';
import {
  deleteFeedback,
  findFeedbackById,
  updateFeedbackStatus,
} from '@/lib/repositories/feedbacks';
import { createActivityLog } from '@/lib/repositories/activity-logs';
import { authenticate } from '@/lib/auth-utils';
import { ValidationError } from '@/lib/postgres';

const FEEDBACK_STATUS_LABELS: Record<string, string> = {
  new: 'Nuevo',
  'in-progress': 'En progreso',
  resolved: 'Resuelto',
};

const FEEDBACK_TYPE_LABELS: Record<string, string> = {
  bug: 'Reporte de error',
  feature: 'Sugerencia',
  question: 'Pregunta',
  other: 'Otro',
};

function feedbackStatusLabel(status: string): string {
  return FEEDBACK_STATUS_LABELS[status] ?? status;
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    // Authenticate as IT admin
    const currentUser = await authenticate(["it_admin"]);
    
    if (!currentUser) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }
    
    const feedbackId = params.id;
    const body = await req.json();
    
    // Check if feedback exists
    const feedback = await findFeedbackById(feedbackId);
    
    if (!feedback) {
      return NextResponse.json(
        { error: "Feedback not found" },
        { status: 404 }
      );
    }
    
    // Update feedback status
    const updatedFeedback = await updateFeedbackStatus(feedbackId, body.status);
    
    // A no-op save is not an auditable change.
    if (body.status !== feedback.status) {
      await createActivityLog({
        action: 'update',
        userId: currentUser.id,
        apartmentNumber: feedback.apartmentNumber,
        targetUserId: feedback.userId,
        details: `Admin IT ${currentUser.name} cambió el estado del feedback #${feedbackId} de '${feedbackStatusLabel(feedback.status)}' a '${feedbackStatusLabel(body.status)}'`,
      });
    }
    
    return NextResponse.json(updatedFeedback);
    
  } catch (error) {
    console.error(`PUT /api/feedback/${params.id} error:`, error);
    if (error instanceof ValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: 'Failed to update feedback status' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    // Authenticate as IT admin
    const currentUser = await authenticate(["it_admin"]);
    
    if (!currentUser) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }
    
    const feedbackId = params.id;
    
    // Check if feedback exists
    const feedback = await findFeedbackById(feedbackId);
    
    if (!feedback) {
      return NextResponse.json(
        { error: "Feedback not found" },
        { status: 404 }
      );
    }
    
    // Delete feedback
    await deleteFeedback(feedbackId);
    
    // Log activity
    await createActivityLog({
      action: 'delete',
      userId: currentUser.id,
      apartmentNumber: feedback.apartmentNumber,
      targetUserId: feedback.userId,
      details: `Admin IT ${currentUser.name} eliminó feedback #${feedbackId} (${FEEDBACK_TYPE_LABELS[feedback.type] ?? feedback.type})`,
    });
    
    return NextResponse.json({ message: "Feedback deleted successfully" });
    
  } catch (error) {
    console.error(`DELETE /api/feedback/${params.id} error:`, error);
    return NextResponse.json(
      { error: 'Failed to delete feedback' },
      { status: 500 }
    );
  }
}
