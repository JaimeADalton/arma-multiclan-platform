import { useNavigate } from 'react-router-dom';
import { EventStatus, type Event } from '../../../types';
import { formatTimeInTimezone } from '../../../utils/eventTime';

interface CalendarEventItemProps {
  event: Event;
}

const statusColors = {
  [EventStatus.DRAFT]: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700',
  [EventStatus.PUBLISHED]: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300 hover:bg-amber-200 dark:hover:bg-amber-900/70',
  [EventStatus.REGISTRATION_OPEN]: 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300 hover:bg-green-200 dark:hover:bg-green-900/70',
  [EventStatus.REGISTRATION_CLOSED]: 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300 hover:bg-blue-200 dark:hover:bg-blue-900/70',
  [EventStatus.FINISHED]: 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-600',
  [EventStatus.ATTENDANCE_CLOSED]: 'bg-gray-200 text-gray-700 dark:bg-gray-800 dark:text-gray-300 hover:bg-gray-300 dark:hover:bg-gray-700',
};

export function CalendarEventItem({ event }: CalendarEventItemProps) {
  const navigate = useNavigate();
  const time = formatTimeInTimezone(event.scheduledDate, event.timezone || 'UTC');

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigate(`/events/${event.id}`);
  };

  return (
    <button
      onClick={handleClick}
      className={`
        w-full text-left px-2 py-1 rounded text-xs font-medium truncate transition-colors cursor-pointer
        ${statusColors[event.status]}
      `}
      title={`${time} - ${event.name}`}
    >
      <span className="font-semibold">{time}</span>{' '}
      <span className="truncate">{event.name}</span>
    </button>
  );
}
