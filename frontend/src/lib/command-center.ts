import api from './api';
import { PatrolOverview } from './patrols';

export interface CommandShift {
  id: string;
  site: { id: string; name: string };
  startTime: string;
  endTime: string;
  status: string;
  requiredGuards: number;
  assignedGuards: number;
  checkedInGuards: number;
  assignments: {
    guardId: string;
    guardName: string;
    checkInAt: string | null;
    checkOutAt: string | null;
    overdue: boolean;
  }[];
}

export interface CommandCenterSnapshot {
  generatedAt: string;
  windowEndsAt: string;
  shifts: CommandShift[];
  incidents: {
    id: string; title: string; severity: string; status: string;
    occurredAt: string; createdAt: string;
    site: { name: string }; guard: { name: string };
  }[];
  openIncidentCount: number;
  alerts: {
    id: string; status: string; triggeredAt: string;
    guardName: string; siteName: string | null;
  }[];
  callOffs: {
    id: string; reason: string | null; reportedAt: string;
    shiftId: string; guardName: string; siteName: string; shiftStartTime: string;
  }[];
  patrols: PatrolOverview;
}

export async function getCommandCenter(): Promise<CommandCenterSnapshot> {
  const response = await api.get<CommandCenterSnapshot>('command-center');
  return response.data;
}

export async function recordShiftCallOff(shiftId: string, guardId: string, reason: string) {
  const response = await api.post(`command-center/shifts/${shiftId}/call-offs`, { guardId, reason });
  return response.data;
}
