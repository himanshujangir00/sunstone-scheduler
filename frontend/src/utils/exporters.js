import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import { api } from "../api/client";

function formatCellLines(cellEntries, maps) {
  return cellEntries
    .map((e) => {
      const subj = maps.subjects[e.subject_id];
      const fac = maps.faculty[e.faculty_id];
      const batch = maps.batches[e.batch_id];
      const room = maps.rooms[e.room_id];
      const labTag = e.is_lab ? " [2-hr Lab]" : "";
      const subTag = e.is_substituted ? " (Sub)" : "";
      return `${subj?.code || ""} ${subj?.name || e.subject_id}${labTag}\n${batch?.name || e.batch_id} • ${room?.name || e.room_id}\n${fac?.name || e.faculty_id}${subTag}`;
    })
    .join("\n---\n");
}

function getEntriesForCell(entries, day, slotId) {
  return entries.filter(
    (e) => e.day === day && (e.slot_id === slotId || e.end_slot_id === slotId)
  );
}

export function exportTimetablePDF({ entries, days, slots, maps, filterLabel }) {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });

  doc.setFillColor(11, 25, 44);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 56, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text("Sunstone Campus — Automated Timetable", 32, 28);
  doc.setFontSize(10);
  doc.setTextColor(245, 158, 11);
  doc.text(
    `View: ${filterLabel}  |  Generated: ${new Date().toLocaleString()}  |  Total Classes: ${entries.length}`,
    32,
    45
  );

  const sortedSlots = [...slots].sort((a, b) => a.order - b.order);
  const head = [["Day", ...sortedSlots.map((s) => `${s.id}\n${s.label}`)]];
  const body = days.map((day) => [
    day,
    ...sortedSlots.map((slot) => {
      if (slot.is_break) return "LUNCH BREAK";
      const cellEntries = getEntriesForCell(entries, day, slot.id);
      return cellEntries.length ? formatCellLines(cellEntries, maps) : "—";
    }),
  ]);

  autoTable(doc, {
    head,
    body,
    startY: 70,
    theme: "grid",
    styles: {
      fontSize: 7,
      cellPadding: 4.5,
      valign: "middle",
      overflow: "linebreak",
      lineColor: [226, 232, 240],
      lineWidth: 0.6,
    },
    headStyles: {
      fillColor: [11, 25, 44],
      textColor: [245, 158, 11],
      fontStyle: "bold",
      halign: "center",
    },
    columnStyles: {
      0: { cellWidth: 46, fontStyle: "bold", fillColor: [248, 250, 252], halign: "center" },
    },
    didParseCell(data) {
      if (
        data.section === "body" &&
        data.column.index > 0 &&
        data.cell.raw === "LUNCH BREAK"
      ) {
        data.cell.styles.fillColor = [254, 243, 199];
        data.cell.styles.textColor = [146, 64, 14];
        data.cell.styles.halign = "center";
        data.cell.styles.fontStyle = "bold";
      }
    },
  });

  const slug = filterLabel.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  doc.save(`sunstone-timetable-${slug}.pdf`);
}

export function exportTimetableExcel({ entries, days, slots, maps, filterLabel }) {
  const wb = XLSX.utils.book_new();
  const sortedSlots = [...slots].sort((a, b) => a.order - b.order);

  // Sheet 1: Visual Transposed Timetable Grid (Days as rows, Time Slots as columns)
  const gridRows = days.map((day) => {
    const row = { Day: day };
    sortedSlots.forEach((slot) => {
      const colKey = `${slot.id} (${slot.label})`;
      if (slot.is_break) {
        row[colKey] = "LUNCH BREAK";
      } else {
        const cellEntries = getEntriesForCell(entries, day, slot.id);
        row[colKey] = cellEntries.length ? formatCellLines(cellEntries, maps) : "";
      }
    });
    return row;
  });

  const wsGrid = XLSX.utils.json_to_sheet(gridRows);
  wsGrid["!cols"] = [{ wch: 10 }, ...sortedSlots.map(() => ({ wch: 28 }))];
  XLSX.utils.book_append_sheet(wb, wsGrid, "Timetable Grid");

  // Sheet 2: Detailed Session List
  const listRows = entries.map((e) => {
    const subj = maps.subjects[e.subject_id];
    const fac = maps.faculty[e.faculty_id];
    const batch = maps.batches[e.batch_id];
    const room = maps.rooms[e.room_id];
    const startSlot = maps.slots[e.slot_id];
    const endSlot = e.end_slot_id ? maps.slots[e.end_slot_id] : startSlot;
    return {
      Day: e.day,
      "Start Time": startSlot?.start_time || e.slot_id,
      "End Time": endSlot?.end_time || "",
      "Subject Code": subj?.code || "",
      "Subject Name": subj?.name || e.subject_id,
      Type: e.is_lab ? "2-hr Continuous Lab" : "Theory Lecture",
      Batch: batch?.name || e.batch_id,
      Faculty: fac?.name || e.faculty_id,
      Room: room?.name || e.room_id,
      Substituted: e.is_substituted ? "Yes" : "No",
    };
  });

  const wsList = XLSX.utils.json_to_sheet(listRows);
  wsList["!cols"] = [
    { wch: 8 },
    { wch: 12 },
    { wch: 12 },
    { wch: 14 },
    { wch: 28 },
    { wch: 20 },
    { wch: 20 },
    { wch: 24 },
    { wch: 18 },
    { wch: 12 },
  ];
  XLSX.utils.book_append_sheet(wb, wsList, "Session List");

  const slug = filterLabel.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  XLSX.writeFile(wb, `sunstone-timetable-${slug}.xlsx`);
}

export async function exportTimetableICS({ filterType, filterId, filterLabel }) {
  const icsContent = await api.fetchIcs(filterType, filterId);
  const blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const slug = (filterLabel || "master").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  a.href = url;
  a.download = `sunstone-timetable-${slug}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
