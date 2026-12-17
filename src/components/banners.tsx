import { messageFor, noticeFor } from "@/lib/messages";
import type { Settings } from "@/lib/types";

export function Banners({ code, notice, settings }: { code?: string; notice?: string; settings: Settings }) {
  const error = messageFor(code, settings);
  const good = noticeFor(notice);
  return (
    <>
      {error ? <p className="banner bad" role="alert">{error}</p> : null}
      {good ? <p className="banner good" role="status">{good}</p> : null}
    </>
  );
}
