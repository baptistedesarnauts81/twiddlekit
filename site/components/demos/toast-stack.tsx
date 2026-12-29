"use client";

import * as React from "react";
import { PushButton } from "@/components/site/controls";
import { toast, ToastStack } from "@/components/ui/toast-stack";
import type { DemoProps } from ".";

const soon = () => new Promise((done) => setTimeout(done, 1800));
const news = [
  () => toast("Link copied"),
  () => toast.success("Invite sent", { description: "Alex has 7 days to accept it." }),
  () => toast("Note archived", { action: { label: "Undo", onClick: () => toast("Note is back") } }),
  () => toast.error("Payment failed", { description: "The card was declined." }),
  () => toast.success("Backup finished"),
];
const publish = () => toast.promise(soon(), { loading: "Publishing", success: "Your page is live", error: "Publishing failed" });
const ten = () => { for (let i = 0; i < 10; i++) setTimeout(news[i % news.length], i * 130); };

/** Two that stay until someone dismisses them, so there is a pile to play with from the start. */
const welcome = () => {
  toast.success("Backup finished", { id: "demo-backup", duration: Infinity });
  toast("Alex left a comment", { id: "demo-comment", duration: Infinity, description: "The new cover looks great." });
};

function ToastStackDemo({ controls }: DemoProps) {
  React.useEffect(welcome, []);
  return (
    // The pile normally sits at the edge of the window. Here it stays in this box.
    <div className={controls ? "relative h-[430px] w-full max-w-[400px]" : "relative h-[380px] w-full max-w-[400px]"}>
      <div className="flex flex-wrap justify-center gap-2">
        <PushButton onClick={news[1]}>Invite</PushButton>
        <PushButton onClick={news[2]}>Archive</PushButton>
        <PushButton onClick={publish}>Publish</PushButton>
        {controls && <><PushButton onClick={news[3]}>Pay</PushButton><PushButton onClick={ten}>Ten at once</PushButton></>}
      </div>
      <ToastStack className="absolute" />
    </div>
  );
}

export default ToastStackDemo;
