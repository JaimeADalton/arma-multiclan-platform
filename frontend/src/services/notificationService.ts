import { api } from './api';
import type { ApiResponse, NotificationDelivery } from '../types';

export const notificationService = {
  retry: async (id: string): Promise<{ delivery: NotificationDelivery }> => {
    const response = await api.post<ApiResponse<{ delivery: NotificationDelivery }>>(
      `/notifications/${id}/retry`
    );
    return response.data.data;
  },
};
