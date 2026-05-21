import { api } from './api';
import type { ApiResponse, Event, CreateEventForm, EventStatus } from '../types';

export interface PaginatedEventsResponse {
  events: Event[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export const eventService = {
  // Obtener todos los eventos con paginación
  getAll: async (filters?: {
    status?: string;
    gameId?: string;
    upcoming?: boolean;
    includeAll?: boolean;
    deleted?: boolean;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<PaginatedEventsResponse> => {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    if (filters?.gameId) params.append('gameId', filters.gameId);
    if (filters?.upcoming) params.append('upcoming', 'true');
    if (filters?.includeAll) params.append('includeAll', 'true');
    if (filters?.deleted) params.append('deleted', 'true');
    if (filters?.search) params.append('search', filters.search);
    if (filters?.page) params.append('page', filters.page.toString());
    if (filters?.limit) params.append('limit', filters.limit.toString());

    const response = await api.get<ApiResponse<PaginatedEventsResponse>>(
      `/events?${params.toString()}`
    );
    return response.data.data;
  },

  // Obtener evento por ID
  getById: async (id: string, filters?: { deleted?: boolean }): Promise<{ event: Event }> => {
    const params = new URLSearchParams();
    if (filters?.deleted) params.append('deleted', 'true');
    const query = params.toString();
    const response = await api.get<ApiResponse<{ event: Event }>>(
      `/events/${id}${query ? `?${query}` : ''}`
    );
    return response.data.data;
  },

  // Crear evento
  create: async (data: CreateEventForm): Promise<{ event: Event }> => {
    const response = await api.post<ApiResponse<{ event: Event }>>('/events', data);
    return response.data.data;
  },

  // Crear evento desde plantilla
  createFromTemplate: async (data: {
    templateEventId: string;
    name: string;
    description?: string;
    briefing?: string;
    scheduledDate: Date;
    timezone?: string;
  }): Promise<{ event: Event }> => {
    const response = await api.post<ApiResponse<{ event: Event }>>(
      '/events/from-template',
      data
    );
    return response.data.data;
  },

  // Actualizar evento
  update: async (
    id: string,
    data: {
      name?: string;
      description?: string;
      briefing?: string;
      gameId?: string;
      scheduledDate?: Date;
      timezone?: string;
      visibility?: 'PUBLIC' | 'PRIVATE';
      invitedClanIds?: string[];
      serverName?: string;
      serverIp?: string;
      serverPort?: string;
      serverPassword?: string;
      squads?: Array<{
        id?: string;
        name: string;
        order: number;
        frequency?: string;
        isCommand?: boolean;
        parentSquadId?: string;
        parentFrequency?: string;
        reservedForClanId?: string | null;
        slots: Array<{
          id?: string;
          role: string;
          order: number;
        }>;
      }>;
    }
  ): Promise<{ event: Event }> => {
    const response = await api.put<ApiResponse<{ event: Event }>>(
      `/events/${id}`,
      data
    );
    return response.data.data;
  },

  // Cambiar estado
  changeStatus: async (
    id: string,
    status: EventStatus
  ): Promise<{ event: Event }> => {
    const response = await api.put<ApiResponse<{ event: Event }>>(
      `/events/${id}/status`,
      { status }
    );
    return response.data.data;
  },

  // Eliminar evento
  delete: async (id: string): Promise<void> => {
    await api.delete(`/events/${id}`);
  },

  // Restaurar evento eliminado
  restore: async (id: string): Promise<{ event: Event }> => {
    const response = await api.patch<ApiResponse<{ event: Event }>>(`/events/${id}/restore`);
    return response.data.data;
  },

  // Subir archivo de briefing (PDF)
  uploadBriefingFile: async (
    eventId: string,
    file: File
  ): Promise<{ event: Event; briefingFileUrl: string }> => {
    const formData = new FormData();
    formData.append('briefingFile', file);

    const response = await api.post<
      ApiResponse<{ event: Event; briefingFileUrl: string }>
    >(`/events/${eventId}/briefing-file`, formData);
    return response.data.data;
  },

  // Subir archivo de modset (HTML)
  uploadModsetFile: async (
    eventId: string,
    file: File
  ): Promise<{ event: Event; modsetFileUrl: string }> => {
    const formData = new FormData();
    formData.append('modsetFile', file);

    const response = await api.post<
      ApiResponse<{ event: Event; modsetFileUrl: string }>
    >(`/events/${eventId}/modset-file`, formData);
    return response.data.data;
  },

  // Eliminar archivo de briefing
  deleteBriefingFile: async (eventId: string): Promise<void> => {
    await api.delete(`/events/${eventId}/briefing-file`);
  },

  // Eliminar archivo de modset
  deleteModsetFile: async (eventId: string): Promise<void> => {
    await api.delete(`/events/${eventId}/modset-file`);
  },

  // Obtener evento público por token (sin autenticación requerida)
  getPublicEvent: async (token: string): Promise<{ event: Event }> => {
    const response = await api.get<ApiResponse<{ event: Event }>>(`/events/public/${token}`);
    return response.data.data;
  },

  // Generar token de link público
  generateShareToken: async (eventId: string): Promise<{ token: string }> => {
    const response = await api.post<ApiResponse<{ token: string }>>(`/events/${eventId}/share-token`);
    return response.data.data;
  },

  getSlotlist: async (eventId: string): Promise<unknown> => {
    const response = await api.get<ApiResponse<unknown>>(`/events/${eventId}/slotlist`);
    return response.data.data;
  },

  getWhitelistTxt: async (eventId: string): Promise<string> => {
    const response = await api.get(`/events/${eventId}/whitelist?format=txt`, {
      responseType: 'text',
    });
    return response.data as string;
  },
};
