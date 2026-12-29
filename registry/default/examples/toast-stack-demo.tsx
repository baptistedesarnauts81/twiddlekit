"use client";

import { toast, ToastStack } from "@/components/ui/toast-stack";

const button = "h-11 cursor-pointer rounded-xl border bg-card px-4 text-[15px] font-medium text-card-foreground";
const wait = () => new Promise((done) => setTimeout(done, 1800));

export default function ToastStackDemo() {
  return (
    <>
      <div className="flex flex-wrap justify-center gap-2">
        <button className={button} onClick={() => toast("Link copied")}>Copy link</button>
        <button className={button} onClick={() => toast.success("Invite sent", { description: "Alex has 7 days to accept it." })}>Invite</button>
        <button className={button} onClick={() => toast("Note archived", { action: { label: "Undo", onClick: () => toast("Note is back") } })}>Archive</button>
        <button className={button} onClick={() => toast.promise(wait(), { loading: "Publishing", success: "Your page is live", error: "Publishing failed" })}>Publish</button>
      </div>
      {/* Place this once, for example in your layout. */}
      <ToastStack />
    </>
  );
}
