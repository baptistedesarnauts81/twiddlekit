"use client";

import { PostLift } from "@/components/ui/post-lift";
import { days } from "./data";

const PostLiftDemo = () => (
  <PostLift days={days} defaultValue={[12, 16]} className="max-w-[460px] border-transparent">
    <PostLift.Dates />
    <PostLift.Value>visitors a day</PostLift.Value>
    <PostLift.Summary />
    <PostLift.Chart>
      <PostLift.Bars />
      <PostLift.Usual />
      <PostLift.Window />
      <PostLift.Badge />
    </PostLift.Chart>
    <PostLift.Axis />
  </PostLift>
);

export default PostLiftDemo;
