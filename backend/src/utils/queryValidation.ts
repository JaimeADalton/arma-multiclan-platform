type QueryValue = string | string[] | undefined;

const asSingleValue = (value: unknown): string | undefined | null => {
  if (value === undefined || value === null) {
    return undefined;
  }

  if (Array.isArray(value)) {
    return null;
  }

  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim();
  return trimmed || undefined;
};

export const parseEnumQuery = <T extends string>(
  value: QueryValue,
  allowedValues: readonly T[],
  label: string
): { value?: T; error?: string } => {
  const raw = asSingleValue(value);
  if (raw === undefined) {
    return {};
  }

  if (raw === null || !allowedValues.includes(raw as T)) {
    return { error: `${label} inválido` };
  }

  return { value: raw as T };
};

export const parseEnumCsvQuery = <T extends string>(
  value: QueryValue,
  allowedValues: readonly T[],
  label: string
): { value?: string; error?: string } => {
  const raw = asSingleValue(value);
  if (raw === undefined) {
    return {};
  }

  if (raw === null) {
    return { error: `${label} inválido` };
  }

  const values = raw.split(',').map((part) => part.trim()).filter(Boolean);
  if (!values.length || values.some((part) => !allowedValues.includes(part as T))) {
    return { error: `${label} inválido` };
  }

  return { value: values.join(',') };
};

export const parsePositiveIntQuery = (
  value: QueryValue,
  label: string,
  defaultValue: number
): { value: number; error?: string } => {
  const raw = asSingleValue(value);
  if (raw === undefined) {
    return { value: defaultValue };
  }

  const parsed = Number(raw);
  if (raw === null || !Number.isInteger(parsed) || parsed < 1) {
    return { value: defaultValue, error: `${label} inválido` };
  }

  return { value: parsed };
};

export const parseBooleanQuery = (
  value: QueryValue,
  label: string,
  defaultValue = false
): { value: boolean; error?: string } => {
  const raw = asSingleValue(value);
  if (raw === undefined) {
    return { value: defaultValue };
  }

  if (raw === 'true') {
    return { value: true };
  }

  if (raw === 'false') {
    return { value: false };
  }

  return { value: defaultValue, error: `${label} inválido` };
};
