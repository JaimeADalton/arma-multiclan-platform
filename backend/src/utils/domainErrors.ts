export const getDomainErrorStatus = (error: unknown, fallbackStatus = 500) => {
  const message = error instanceof Error ? error.message : String(error || '');

  if (/no autenticado/i.test(message)) {
    return 401;
  }

  if (
    /no tienes permisos/i.test(message) ||
    /solo puedes/i.test(message) ||
    /solo los/i.test(message) ||
    /como líder/i.test(message) ||
    /no perteneces/i.test(message) ||
    /no puede participar/i.test(message)
  ) {
    return 403;
  }

  if (/no encontrad[oa]/i.test(message)) {
    return 404;
  }

  if (
    /ya est[áa]/i.test(message) ||
    /ya fue/i.test(message) ||
    /finalizado/i.test(message) ||
    /inactivo/i.test(message) ||
    /ocupado/i.test(message) ||
    /bloqueado temporalmente/i.test(message) ||
    /debe estar activo/i.test(message) ||
    /no se puede modificar/i.test(message)
  ) {
    return 409;
  }

  if (
    /inv[áa]lid/i.test(message) ||
    /obligatorio/i.test(message) ||
    /datos incompletos/i.test(message) ||
    /debe/i.test(message) ||
    /debes/i.test(message) ||
    /fecha pasada/i.test(message) ||
    /timezone/i.test(message) ||
    /visibilidad/i.test(message) ||
    /rol/i.test(message) ||
    /estado/i.test(message) ||
    /no existen/i.test(message)
  ) {
    return 400;
  }

  return fallbackStatus;
};

export const shouldLogAsServerError = (status: number) => status >= 500;
