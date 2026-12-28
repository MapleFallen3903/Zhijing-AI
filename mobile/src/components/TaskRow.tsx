import { MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { GlassButtonGroup, GlassButtonGroupItem } from "@/components/liquid-glass/glass-button-group";
import {
  GlassMenu,
  GlassMenuCheckboxItem,
  GlassMenuContent,
  GlassMenuItem,
  GlassMenuSeparator,
  GlassMenuTrigger,
} from "@/components/liquid-glass/glass-menu";
import { GlassCheck, SUBTLE, SubjectTag } from "@/components/ui";
import { taskTypeLabel } from "@/lib/subjects";
import type { Task } from "@/lib/types";

export function TaskRow({
  task,
  onToggle,
  onEdit,
  onDelete,
  busy = false,
}: {
  task: Task;
  onToggle: (task: Task) => void;
  onEdit?: (task: Task) => void;
  onDelete?: (task: Task) => void;
  busy?: boolean;
}) {
  const done = task.status === "done";
  return (
    <div className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
      <div className="flex shrink-0 items-center">
        <GlassCheck checked={done} onChange={() => onToggle(task)} size="md" disabled={busy} />
      </div>
      <div className="min-w-0 flex-1">
        <div className={`text-[15px] font-semibold leading-snug ${done ? `line-through ${SUBTLE}` : "text-[#18181b] dark:text-white"}`}>
          {task.title}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <SubjectTag subject={task.subject} small />
          <span className={`text-xs ${SUBTLE}`}>{taskTypeLabel(task.type)} · {task.durationMin} 分钟</span>
        </div>
        {task.description && <p className={`mt-1 line-clamp-2 text-xs leading-relaxed ${SUBTLE}`}>{task.description}</p>}
      </div>
      <GlassMenu>
        <GlassButtonGroup aria-label={`${task.title} 操作`} size="md" className="shrink-0">
          <GlassMenuTrigger asChild>
            <GlassButtonGroupItem aria-label={`任务操作 ${task.title}`} className="px-0" disabled={busy}>
              <MoreHorizontal />
            </GlassButtonGroupItem>
          </GlassMenuTrigger>
        </GlassButtonGroup>
        <GlassMenuContent align="end">
          <GlassMenuCheckboxItem value="done" checked={done} onCheckedChange={() => onToggle(task)} closeOnSelect>
            已完成
          </GlassMenuCheckboxItem>
          {onEdit && (
            <GlassMenuItem onSelect={() => onEdit(task)}>
              <Pencil />
              编辑任务
            </GlassMenuItem>
          )}
          {onDelete && (
            <>
              <GlassMenuSeparator />
              <GlassMenuItem destructive onSelect={() => onDelete(task)}>
                <Trash2 />
                删除任务
              </GlassMenuItem>
            </>
          )}
        </GlassMenuContent>
      </GlassMenu>
    </div>
  );
}
