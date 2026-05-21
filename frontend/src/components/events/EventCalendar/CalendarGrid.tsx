import {
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameMonth,
} from 'date-fns';
import { CalendarDay } from './CalendarDay';
import type { Event } from '../../../types';
import { getDateKeyInTimezone } from '../../../utils/eventTime';

interface CalendarGridProps {
  currentDate: Date;
  events: Event[];
}

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export function CalendarGrid({ currentDate, events }: CalendarGridProps) {
  // Get all days to display in the calendar
  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(currentDate);
  const calendarStart = startOfWeek(monthStart, { weekStartsOn: 1 }); // Monday
  const calendarEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });

  const days = eachDayOfInterval({ start: calendarStart, end: calendarEnd });

  const getEventsForDay = (date: Date): Event[] => {
    const matchingEvents = events.filter(
      (event) =>
        getDateKeyInTimezone(event.scheduledDate, event.timezone || 'UTC') ===
        getDateKeyInTimezone(date, event.timezone || 'UTC')
    );

    return matchingEvents.sort(
      (a, b) =>
        new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime()
    );
  };

  return (
    <div className="border border-military-200 dark:border-gray-700 rounded-lg overflow-hidden">
      {/* Weekday headers */}
      <div className="grid grid-cols-7 bg-military-100 dark:bg-gray-700">
        {WEEKDAYS.map((day) => (
          <div
            key={day}
            className="py-2 text-center text-sm font-semibold text-military-700 dark:text-gray-300 border-b border-military-200 dark:border-gray-600"
          >
            <span className="hidden sm:inline">{day}</span>
            <span className="sm:hidden">{day.charAt(0)}</span>
          </div>
        ))}
      </div>

      {/* Calendar days */}
      <div className="grid grid-cols-7">
        {days.map((day) => (
          <CalendarDay
            key={day.toISOString()}
            date={day}
            isCurrentMonth={isSameMonth(day, currentDate)}
            events={getEventsForDay(day)}
          />
        ))}
      </div>
    </div>
  );
}
