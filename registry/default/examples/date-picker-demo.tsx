"use client";

import { DatePicker } from "@/components/ui/date-picker";

export default function DatePickerDemo() {
  return (
    <DatePicker mode="range" onValueChange={({ from, to }) => console.log(from, to)}>
      <DatePicker.Header>
        <DatePicker.Title />
        <DatePicker.Previous />
        <DatePicker.Next />
      </DatePicker.Header>
      <DatePicker.Months />
      <DatePicker.Footer>
        <DatePicker.Value>Pick your dates</DatePicker.Value>
        <DatePicker.Length />
      </DatePicker.Footer>
    </DatePicker>
  );
}
