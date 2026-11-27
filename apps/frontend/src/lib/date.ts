export const pad = (value: number) => String(value).padStart(2, '0');

export const dateKey = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export const shiftDate = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return dateKey(date);
};

export const formatTimer = (seconds: number) => `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`;
