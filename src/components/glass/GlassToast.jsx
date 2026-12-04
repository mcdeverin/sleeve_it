import { toast } from "sonner";

/** Thin wrapper so every notification shares the same glass treatment. */
export const notify = {
  saved: (message) => toast.success(message),
  info: (message) => toast(message),
  error: (message) => toast.error(message),
  undo: (message, onUndo) =>
    toast(message, {
      action: { label: "Undo", onClick: onUndo },
      duration: 8000,
    }),
};

export default notify;