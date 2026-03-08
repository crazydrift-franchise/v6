import { useMemo, useState } from "react";
import {
  format, parseISO, getDaysInMonth, startOfMonth, endOfMonth,
  isBefore, isAfter, isWithinInterval
} from "date-fns";
import { ChevronLeft, ChevronRight, CheckCircle2, Clock, TrendingUp, User } from "lucide-react";
import { Task, KanbanStatus, KANBAN_COLUMNS, RU_MONTHS, RU_MONTHS_SHORT } from "./calendarTypes";

// ── helpers ───────────────────────────────────────────────────
function pad(n: number) { return String(n).padStart(2, "0"); }

interface Period {
  label: string;
  from: string; // YYYY-MM-DD
  to: string;
}

function getPeriodsForMonth(year: number, month: number): [Period, Period] {
  const lastDay = getDaysInMonth(new Date(year, month));
  const y = String(year);
  const m = pad(month + 1);
  return [
    { label: `1–15 ${RU_MONTHS_SHORT[month]}`, from: `${y}-${m}-01`, to: `${y}-${m}-15` },
    { label: `16–${lastDay} ${RU_MONTHS_SHORT[month]}`, from: `${y}-${m}-16`, to: `${y}-${m}-${pad(lastDay)}` },
  ];
}

function taskIntersects(task: Task, from: string, to: string): boolean {
  return task.startDate <= to && task.endDate >= from;
}

interface ReportViewProps {
  tasks: Task[];
}

// ── Period Card ───────────────────────────────────────────────
function PeriodCard({ period, tasks }: { period: Period; tasks: Task[] }) {
  const periodTasks = tasks.filter(t => taskIntersects(t, period.from, period.to));

  const byAssignee = useMemo(() => {
    const map = new Map<string, { name: string; color: string; tasks: Task[] }>();
    // "Без ответственного" bucket
    const noAssignee: Task[] = [];

    periodTasks.forEach(task => {
      if (!task.assignees || task.assignees.length === 0) {
        noAssignee.push(task);
      } else {
        task.assignees.forEach(a => {
          if (!map.has(a.id)) map.set(a.id, { name: a.name, color: a.color, tasks: [] });
          map.get(a.id)!.tasks.push(task);
        });
      }
    });

    const result = Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
    if (noAssignee.length > 0) result.push({ name: "Без ответственного", color: "#9CA3AF", tasks: noAssignee });
    return result;
  }, [periodTasks]);

  const doneCount = periodTasks.filter(t => t.status === "done").length;
  const total = periodTasks.length;
  const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;

  return (
    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm">
      {/* Period header */}
      <div className="px-5 py-3 bg-gradient-to-r from-blue-50 to-indigo-50 border-b border-gray-200 flex items-center justify-between">
        <div>
          <h3 className="font-bold text-gray-900 text-sm">{period.label}</h3>
          <p className="text-xs text-gray-500 mt-0.5">{period.from} — {period.to}</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right">
            <p className="text-xs text-gray-400">Выполнено</p>
            <p className="text-sm font-bold" style={{ color: pct === 100 ? "#10B981" : pct > 50 ? "#3B82F6" : "#F97316" }}>
              {doneCount} / {total}
            </p>
          </div>
          {/* Progress ring */}
          <div className="relative w-10 h-10 flex-shrink-0">
            <svg className="w-10 h-10 -rotate-90" viewBox="0 0 36 36">
              <circle cx="18" cy="18" r="15" fill="none" stroke="#E5E7EB" strokeWidth="3" />
              <circle cx="18" cy="18" r="15" fill="none"
                stroke={pct === 100 ? "#10B981" : pct > 50 ? "#3B82F6" : "#F97316"}
                strokeWidth="3"
                strokeDasharray={`${pct * 0.942} 94.2`}
                strokeLinecap="round" />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center text-xs font-bold text-gray-700">{pct}%</span>
          </div>
        </div>
      </div>

      {/* No tasks */}
      {total === 0 && (
        <div className="px-5 py-8 text-center text-gray-400 text-sm">Нет задач в этом периоде</div>
      )}

      {/* By assignee */}
      {byAssignee.map((group, gi) => (
        <div key={gi} className="border-t border-gray-50 first:border-t-0">
          {/* Assignee header */}
          <div className="px-4 py-2 flex items-center gap-2 bg-gray-50/60">
            <div className="w-5 h-5 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0"
              style={{ backgroundColor: group.color }}>
              {group.name === "Без ответственного" ? "?" : group.name.charAt(0).toUpperCase()}
            </div>
            <span className="text-xs font-semibold text-gray-600">{group.name}</span>
            <span className="text-xs text-gray-400 ml-auto">
              {group.tasks.filter(t => t.status === "done").length}/{group.tasks.length}
            </span>
          </div>

          {/* Tasks */}
          <div className="divide-y divide-gray-50">
            {group.tasks.map(task => {
              const col = KANBAN_COLUMNS.find(c => c.id === task.status);
              const today = new Date(); today.setHours(0, 0, 0, 0);
              const isOverdue = parseISO(task.endDate) < today && task.status !== "done";
              return (
                <div key={task.id} className="px-4 py-2.5 flex items-start gap-2.5 hover:bg-gray-50 transition-colors">
                  <div className="w-2 h-2 rounded-full mt-1.5 flex-shrink-0" style={{ backgroundColor: task.color }} />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-gray-800 truncate">{task.title}</p>
                    <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                      {task.category && <span className="text-gray-400" style={{ fontSize: "10px" }}>{task.category}</span>}
                      <span className="text-gray-300" style={{ fontSize: "10px" }}>·</span>
                      <span className={isOverdue ? "text-red-400" : "text-gray-400"} style={{ fontSize: "10px" }}>
                        {format(parseISO(task.startDate), "dd.MM")} — {format(parseISO(task.endDate), "dd.MM")}
                      </span>
                    </div>
                    {task.description && (
                      <p className="text-gray-400 mt-0.5 line-clamp-1" style={{ fontSize: "10px" }}>{task.description}</p>
                    )}
                  </div>
                  <span className="px-1.5 py-0.5 rounded text-white flex-shrink-0" style={{ backgroundColor: col?.color, fontSize: "10px", fontWeight: 500 }}>
                    {col?.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Main Report View ──────────────────────────────────────────
export function ReportView({ tasks }: ReportViewProps) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());

  const [p1, p2] = getPeriodsForMonth(year, month);

  const prevMonth = () => {
    if (month === 0) { setMonth(11); setYear(y => y - 1); }
    else setMonth(m => m - 1);
  };
  const nextMonth = () => {
    if (month === 11) { setMonth(0); setYear(y => y + 1); }
    else setMonth(m => m + 1);
  };

  // Summary stats for the month
  const allMonthTasks = tasks.filter(t =>
    taskIntersects(t, `${year}-${pad(month + 1)}-01`, `${year}-${pad(month + 1)}-${pad(getDaysInMonth(new Date(year, month)))}`)
  );
  const doneMonth = allMonthTasks.filter(t => t.status === "done").length;

  return (
    <div className="flex-1 overflow-auto bg-slate-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-5 py-4 sticky top-0 z-10">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-gray-900 font-bold text-lg flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-blue-500" />
              Отчёт по задачам
            </h2>
            <p className="text-xs text-gray-400 mt-0.5">
              Два периода месяца · По ответственным · {allMonthTasks.length} задач / {doneMonth} выполнено
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={prevMonth} className="w-8 h-8 rounded-xl border border-gray-200 flex items-center justify-center hover:bg-gray-50 transition-colors">
              <ChevronLeft className="w-4 h-4 text-gray-500" />
            </button>
            <span className="text-sm font-semibold text-gray-800 min-w-[130px] text-center">
              {RU_MONTHS[month]} {year}
            </span>
            <button onClick={nextMonth} className="w-8 h-8 rounded-xl border border-gray-200 flex items-center justify-center hover:bg-gray-50 transition-colors">
              <ChevronRight className="w-4 h-4 text-gray-500" />
            </button>
          </div>
        </div>
      </div>

      {/* Two-column layout */}
      <div className="p-5 grid grid-cols-1 xl:grid-cols-2 gap-5 max-w-[1600px] mx-auto">
        <PeriodCard period={p1} tasks={tasks} />
        <PeriodCard period={p2} tasks={tasks} />
      </div>
    </div>
  );
}
