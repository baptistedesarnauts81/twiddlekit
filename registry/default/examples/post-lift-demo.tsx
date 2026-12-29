"use client";

import { PostLift } from "@/components/ui/post-lift";

const days = [74, 88, 81, 69, 92, 78, 85, 71, 90, 83, 77, 86, 262, 301, 224, 173, 96, 82, 75, 89, 80, 72, 84, 79]
  .map((value, i) => ({ label: `${i + 1} Dec`, value }));

export default function PostLiftDemo() {
  return (
    <PostLift days={days} defaultValue={[12, 16]}>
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
}
