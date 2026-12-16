import { Injectable, inject } from '@angular/core';
import { LoadingController } from '@ionic/angular';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  DbDayWithExercises,
  DbWorkoutProgram,
  DbWorkoutLog,
  DbUserExercisePr,
} from '../models/database.types';
import {
  GeneratedProgram,
} from './program-generator/models/generator.types';
import type { ExportableExercise, ExportableDay, ExportableProgram, PdfScheduleItem } from '../models/interfaces';
export type { ExportableExercise, ExportableDay, ExportableProgram } from '../models/interfaces';


@Injectable({
  providedIn: 'root',
})
export class PdfExportService {
  private loadingCtrl = inject(LoadingController);

  private async withLoadingOverlay(fn: () => void): Promise<void> {
    const loading = await this.loadingCtrl.create({
      message: 'Preparing your gym sheet...',
      spinner: 'crescent',
    });
    await loading.present();
    await new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 40)));
    try {
      fn();
    } finally {
      await loading.dismiss().catch(() => {});
    }
  }

  /**
   * Export a program loaded on ProgramDetailPage.
   */
  async exportProgramDetail(
    program: DbWorkoutProgram & {
      days: DbDayWithExercises[];
      author_name?: string | null;
      author_avatar?: string | null;
    }
  ): Promise<void> {
    const assignedWeekdays = this.resolveAssignedWeekdays(
      (program.days || []).map((d) => d.day_name),
      program.schedule_days,
      program.generator_settings?.selected_days || program.generator_settings?.schedule_days
    );

    const exportable: ExportableProgram = {
      title: program.title,
      description: program.description,
      difficulty: program.difficulty,
      goal_category: program.goal_category,
      split_type: this.resolveSplitType(program),
      author_name: program.author_name || 'Athlete',
      created_at: program.created_at,
      days: (program.days || []).map((day, idx) => ({
        day_name: this.cleanDayName(day.day_name) || `Day ${idx + 1}`,
        weekday: assignedWeekdays[idx] || `Day ${idx + 1}`,
        day_notes: day.day_notes,
        exercises: (day.exercises || []).map((we) => ({
          name: we.exercise?.name_en || 'Exercise',
          primary_muscles: we.exercise?.primary_muscles || [],
          equipment: we.exercise?.equipment ? [we.exercise.equipment] : [],
          sets: we.sets || 3,
          reps: we.reps || '8-12',
          rest_seconds: we.rest_seconds || 90,
          notes: we.notes || '',
        })),
      })),
    };

    await this.withLoadingOverlay(() => this.generatePdf(exportable));
  }

  /**
   * Export a program from the Smart Program Generator preview modal.
   */
  async exportGeneratedProgram(program: GeneratedProgram, authorName = 'Athlete'): Promise<void> {
    const settings = program.generator_settings;
    const splitType =
      this.formatSplitType(settings?.split_type) ||
      this.inferSplitFromNames(
        (program.days || []).map((d) => d.day_name),
        program.title,
        program.description
      );

    const assignedWeekdays = this.resolveAssignedWeekdays(
      (program.days || []).map((d) => d.day_name),
      settings?.selected_days,
      settings?.selected_days
    );

    const exportable: ExportableProgram = {
      title: program.title,
      description: program.description,
      difficulty: settings?.difficulty || 'intermediate',
      goal_category: settings?.goal_category || [],
      split_type: splitType,
      author_name: authorName,
      days: (program.days || []).map((day, idx) => ({
        day_name: this.cleanDayName(day.day_name) || `Day ${idx + 1}`,
        weekday: assignedWeekdays[idx] || `Day ${idx + 1}`,
        exercises: (day.exercises || []).map((ge) => ({
          name: ge.exercise.name_en,
          primary_muscles: ge.exercise.primary_muscles || [],
          equipment: ge.exercise.equipment ? [ge.exercise.equipment] : [],
          sets: ge.sets,
          reps: ge.reps,
          rest_seconds: ge.rest_seconds,
          notes: ge.notes,
          rpe: ge.rpe,
          tempo: ge.tempo,
          is_amrap: ge.is_amrap,
          weight_kg: ge.weight_kg,
          weight_percentage: ge.weight_percentage,
          superset_group: ge.superset_group,
        })),
      })),
    };

    await this.withLoadingOverlay(() => this.generatePdf(exportable));
  }

  /**
   * Generates and triggers download of the styled PDF document.
   */
  generatePdf(program: ExportableProgram): void {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 14;
    const contentWidth = pageWidth - margin * 2;
    let y = margin;

    // --- 1. Header Brand Banner ---
    // Top banner background
    doc.setFillColor(18, 18, 28); // #12121c (Dark obsidian)
    doc.rect(margin, y, contentWidth, 22, 'F');

    // Gold accent bar at left
    doc.setFillColor(229, 177, 58); // #E5B13A (Gold accent)
    doc.rect(margin, y, 3, 22, 'F');

    // Brand text
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(229, 177, 58); // Gold
    doc.text('LIFTTROVE', margin + 7, y + 9);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(170, 170, 190);
    doc.text('WORKOUT PROGRAM & TRAINING LOG', margin + 7, y + 15);

    // Date / Author on right of banner
    const authorText = `Athlete: ${program.author_name || 'Athlete'}`;
    doc.setFontSize(8.5);
    doc.setTextColor(200, 200, 215);
    doc.text(authorText, pageWidth - margin - 5, y + 9, { align: 'right' });

    const dateStr = program.created_at
      ? new Date(program.created_at).toLocaleDateString(undefined, {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        })
      : new Date().toLocaleDateString(undefined, {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        });
    doc.text(`Generated: ${dateStr}`, pageWidth - margin - 5, y + 15, { align: 'right' });

    y += 28;

    // --- 2. Program Title & Badges ---
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.setTextColor(24, 24, 32);

    // Wrap program title if long
    const titleLines = doc.splitTextToSize(program.title || 'Workout Program', contentWidth);
    doc.text(titleLines, margin, y);
    y += titleLines.length * 7 + 2;

    // Meta Badges (Difficulty, Goals, Days count, Total moves)
    const totalExercises = program.days.reduce(
      (sum, d) => sum + (d.exercises ? d.exercises.length : 0),
      0
    );
    const badges: string[] = [];
    if (program.split_type) {
      badges.push(`Split: ${program.split_type}`);
    }
    if (program.difficulty) {
      badges.push(`Level: ${this.capitalize(program.difficulty)}`);
    }
    if (program.goal_category && program.goal_category.length > 0) {
      badges.push(`Goal: ${program.goal_category.map((g) => this.capitalize(g)).join(', ')}`);
    }
    const assignedDaysShort = program.days
      .map((d) => (d.weekday ? d.weekday.slice(0, 3) : ''))
      .filter(Boolean);
    const workoutCount = Math.min(program.days.length, 7);
    const restCount = 7 - workoutCount;
    const scheduleBadge = restCount > 0
      ? `Schedule: ${workoutCount} Training Days • ${restCount} Rest Days (${assignedDaysShort.join(', ')})`
      : `Schedule: 7 Training Days (Daily)`;
    badges.push(scheduleBadge);
    badges.push(`Total Exercises: ${totalExercises}`);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);

    let badgeX = margin;
    for (const badge of badges) {
      const badgeWidth = doc.getTextWidth(badge) + 7;
      if (badgeX + badgeWidth > pageWidth - margin) {
        badgeX = margin;
        y += 6;
      }
      doc.setFillColor(240, 240, 245);
      doc.roundedRect(badgeX, y - 4, badgeWidth, 5.5, 1, 1, 'F');
      doc.setTextColor(60, 60, 75);
      doc.text(badge, badgeX + 3.5, y);
      badgeX += badgeWidth + 3;
    }
    y += 7;

    // --- 3. Description / Objective Box (if present) ---
    if (program.description && program.description.trim()) {
      doc.setFillColor(248, 248, 252);
      doc.setDrawColor(225, 225, 235);
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8.5);
      doc.setTextColor(80, 80, 95);

      const descLines = doc.splitTextToSize(program.description.trim(), contentWidth - 8);
      const boxHeight = descLines.length * 4.5 + 8;

      // Check if box fits on first page
      if (y + boxHeight > pageHeight - 30) {
        doc.addPage();
        y = margin;
      }

      doc.roundedRect(margin, y, contentWidth, boxHeight, 1.5, 1.5, 'FD');
      // Left border accent
      doc.setFillColor(108, 92, 231); // purple accent line
      doc.rect(margin, y, 2, boxHeight, 'F');

      doc.text(descLines, margin + 5, y + 5.5);
      y += boxHeight + 6;
    } else {
      y += 2;
    }

    // --- 3.5 Weekly Schedule Planner Strip ---
    const weekDayDefs = [
      { short: 'MON', full: 'Monday' },
      { short: 'TUE', full: 'Tuesday' },
      { short: 'WED', full: 'Wednesday' },
      { short: 'THU', full: 'Thursday' },
      { short: 'FRI', full: 'Friday' },
      { short: 'SAT', full: 'Saturday' },
      { short: 'SUN', full: 'Sunday' },
    ];

    const dayByWeekday = new Map<string, (typeof program.days)[0]>();
    program.days.forEach((d) => {
      if (d.weekday) {
        dayByWeekday.set(d.weekday.toLowerCase(), d);
      }
    });

    if (y + 22 > pageHeight - 35) {
      doc.addPage();
      y = margin;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 30, 45);
    doc.text('WEEKLY SCHEDULE OVERVIEW', margin, y + 1);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(110, 110, 130);
    doc.text(
      `${workoutCount} Training Days  •  ${restCount} Rest Days`,
      pageWidth - margin,
      y + 1,
      { align: 'right' }
    );

    y += 4;

    const colGap = 2;
    const colW = (contentWidth - 6 * colGap) / 7;
    const colH = 13.5;

    weekDayDefs.forEach((wd, i) => {
      const colX = margin + i * (colW + colGap);
      const workoutDay = dayByWeekday.get(wd.full.toLowerCase());

      if (workoutDay) {
        // Workout slot: warm ivory background with gold border
        doc.setFillColor(254, 252, 244);
        doc.setDrawColor(229, 177, 58);
        doc.setLineWidth(0.3);
        doc.roundedRect(colX, y, colW, colH, 1, 1, 'FD');

        // Day short name in bold gold
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(180, 130, 20);
        doc.text(wd.short, colX + colW / 2, y + 3.8, { align: 'center' });

        // Workout Day Title (truncated)
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6);
        doc.setTextColor(25, 25, 35);
        const cleanName = this.cleanDayName(workoutDay.day_name) || 'Workout';
        const shortName = cleanName.length > 11 ? cleanName.slice(0, 10) + '..' : cleanName;
        doc.text(shortName, colX + colW / 2, y + 7.8, { align: 'center' });

        // Exercise count
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(5.5);
        doc.setTextColor(120, 120, 135);
        doc.text(`${workoutDay.exercises.length} exercises`, colX + colW / 2, y + 11.5, { align: 'center' });
      } else {
        // Rest slot: subtle slate background
        doc.setFillColor(248, 248, 252);
        doc.setDrawColor(220, 220, 235);
        doc.setLineWidth(0.2);
        doc.roundedRect(colX, y, colW, colH, 1, 1, 'FD');

        // Day short name in slate
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(100, 100, 125);
        doc.text(wd.short, colX + colW / 2, y + 3.8, { align: 'center' });

        // REST badge
        doc.setFillColor(232, 228, 248);
        doc.roundedRect(colX + 3, y + 5.2, colW - 6, 3.2, 0.5, 0.5, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(5.2);
        doc.setTextColor(108, 92, 231);
        doc.text('REST DAY', colX + colW / 2, y + 7.6, { align: 'center' });

        // Recovery label
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(5.5);
        doc.setTextColor(125, 125, 145);
        doc.text('Recovery', colX + colW / 2, y + 11.5, { align: 'center' });
      }
    });

    y += colH + 7;

    // --- 4. Detailed Schedule & Exercise Tables ---
    const scheduleFlow: PdfScheduleItem[] = [];
    const coveredDays = new Set<(typeof program.days)[0]>();

    weekDayDefs.forEach((wd) => {
      const match = dayByWeekday.get(wd.full.toLowerCase());
      if (match) {
        scheduleFlow.push({
          type: 'workout',
          weekday: wd.full,
          day: match,
        });
        coveredDays.add(match);
      } else {
        scheduleFlow.push({
          type: 'rest',
          weekday: wd.full,
        });
      }
    });

    // Append any extra days (e.g. if program has >7 days)
    program.days.forEach((day) => {
      if (!coveredDays.has(day)) {
        scheduleFlow.push({
          type: 'workout',
          weekday: day.weekday || 'Extra Day',
          day,
        });
      }
    });

    for (let flowIndex = 0; flowIndex < scheduleFlow.length; flowIndex++) {
      const item = scheduleFlow[flowIndex];

      if (item.type === 'workout' && item.day) {
        const day = item.day;
        const dayEstMinutes = this.estimateDayDuration(day.exercises);

        // Check if we need a new page for the day header
        if (y > pageHeight - 45) {
          doc.addPage();
          y = margin;
        }

        // Day Header Section
        doc.setFillColor(242, 242, 248);
        doc.roundedRect(margin, y, contentWidth, 8.5, 1, 1, 'F');

        doc.setFillColor(229, 177, 58); // Gold left indicator
        doc.rect(margin, y, 3, 8.5, 'F');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10.5);
        doc.setTextColor(20, 20, 30);
        const weekdayPrefix = item.weekday ? `${item.weekday.toUpperCase()}  •  ` : '';
        const dayTitle = `${weekdayPrefix}${day.day_name}`;
        doc.text(dayTitle, margin + 6, y + 5.8);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(110, 110, 130);
        const dayMeta = `~${dayEstMinutes} min  |  ${day.exercises.length} exercise${
          day.exercises.length !== 1 ? 's' : ''
        }`;
        doc.text(dayMeta, pageWidth - margin - 4, y + 5.8, { align: 'right' });

        y += 10.5;

        // Day notes if present
        if (day.day_notes && day.day_notes.trim()) {
          doc.setFont('helvetica', 'italic');
          doc.setFontSize(8);
          doc.setTextColor(100, 100, 115);
          const dayNoteLines = doc.splitTextToSize(`Notes: ${day.day_notes.trim()}`, contentWidth - 4);
          if (y + dayNoteLines.length * 4 + 12 > pageHeight - margin) {
            doc.addPage();
            y = margin;
          }
          doc.text(dayNoteLines, margin + 2, y + 3);
          y += dayNoteLines.length * 4 + 2;
        }

        // Exercise Rows for autoTable
        const tableRows = day.exercises.map((ex, idx) => {
          const detailsParts: string[] = [];
          if (ex.rpe) detailsParts.push(`RPE ${ex.rpe}`);
          if (ex.tempo) detailsParts.push(`Tempo: ${ex.tempo}`);
          if (ex.weight_percentage) {
            detailsParts.push(
              ex.weight_kg
                ? `${ex.weight_percentage}% 1RM (${ex.weight_kg}kg)`
                : `${ex.weight_percentage}% 1RM`
            );
          } else if (ex.weight_kg) {
            detailsParts.push(`${ex.weight_kg}kg`);
          }
          if (ex.is_amrap) detailsParts.push('Final set AMRAP');
          if (ex.superset_group) detailsParts.push(`Superset #${ex.superset_group}`);
          if (ex.notes && ex.notes.trim()) detailsParts.push(ex.notes.trim());

          const subMeta: string[] = [];
          if (ex.primary_muscles?.length) {
            subMeta.push(ex.primary_muscles.map((m) => this.capitalize(m)).join(', '));
          }
          if (ex.equipment?.length) {
            subMeta.push(ex.equipment.map((e) => this.capitalize(e)).join(', '));
          }

          const nameWithMeta = subMeta.length > 0
            ? `${ex.name}\n${subMeta.join(' • ')}`
            : ex.name;

          return [
            String(idx + 1),
            nameWithMeta,
            String(ex.sets),
            String(ex.reps ?? '-'),
            `${ex.rest_seconds}s`,
            detailsParts.length > 0 ? detailsParts.join(' • ') : '-',
          ];
        });

        // Render Exercise Table
        autoTable(doc, {
          startY: y,
          margin: { left: margin, right: margin },
          head: [['#', 'Exercise', 'Sets', 'Reps', 'Rest', 'Guidance & Notes']],
          body: tableRows,
          theme: 'grid',
          headStyles: {
            fillColor: [32, 32, 45],
            textColor: [255, 255, 255],
            fontSize: 8.5,
            fontStyle: 'bold',
            halign: 'left',
            cellPadding: 2.2,
          },
          styles: {
            fontSize: 8,
            cellPadding: 2.4,
            textColor: [35, 35, 45],
            lineColor: [230, 230, 238],
            lineWidth: 0.15,
            overflow: 'linebreak',
          },
          alternateRowStyles: {
            fillColor: [252, 252, 254],
          },
          columnStyles: {
            0: { cellWidth: 8, halign: 'center', fontStyle: 'bold' },
            1: { cellWidth: 64, fontStyle: 'bold' },
            2: { cellWidth: 14, halign: 'center' },
            3: { cellWidth: 18, halign: 'center' },
            4: { cellWidth: 16, halign: 'center' },
            5: { cellWidth: 'auto', textColor: [90, 90, 105], fontSize: 7.5 },
          },
          didParseCell: (data) => {
            if (data.section === 'body' && data.column.index === 1) {
              // Keep default styling
            }
          },
        });

        // Update y position after table
        const finalY = (doc as any).lastAutoTable?.finalY;
        y = (finalY || y) + 7;
      } else {
        // Rest Day Block
        if (y > pageHeight - 30) {
          doc.addPage();
          y = margin;
        }

        const restBoxHeight = 14.5;
        doc.setFillColor(247, 247, 252);
        doc.setDrawColor(220, 220, 235);
        doc.setLineWidth(0.25);
        doc.roundedRect(margin, y, contentWidth, restBoxHeight, 1.2, 1.2, 'FD');

        // Left accent bar in calm purple
        doc.setFillColor(124, 92, 191);
        doc.rect(margin, y, 2.5, restBoxHeight, 'F');

        // Rest Day Badge
        doc.setFillColor(232, 228, 248);
        doc.roundedRect(margin + 5, y + 2.5, 17, 4.2, 0.6, 0.6, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.5);
        doc.setTextColor(95, 65, 175);
        doc.text('REST DAY', margin + 6.2, y + 5.5);

        // Title
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(30, 30, 45);
        doc.text(`${item.weekday.toUpperCase()}  •  Active Recovery & Muscle Rebuilding`, margin + 25, y + 5.6);

        // Guidance text
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.3);
        doc.setTextColor(100, 100, 120);
        doc.text(
          'Muscles repair & rebuild during recovery. Prioritize hydration, optimal protein intake, light mobility, and 7-9 hours of sleep.',
          margin + 5,
          y + 11.2
        );

        y += restBoxHeight + 6;
      }
    }

    // --- 5. Pagination & Page Footers ---
    const totalPages = doc.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);

      // Bottom divider line
      doc.setDrawColor(220, 220, 230);
      doc.setLineWidth(0.2);
      doc.line(margin, pageHeight - 10, pageWidth - margin, pageHeight - 10);

      // Footer branding & page count
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(140, 140, 155);
      doc.text(
        'LiftTrove - Create, Discover & Share Workout Programs',
        margin,
        pageHeight - 6
      );
      doc.text(
        `Page ${i} of ${totalPages}`,
        pageWidth - margin,
        pageHeight - 6,
        { align: 'right' }
      );
    }

    // --- 6. Save PDF File ---
    const sanitizedTitle = (program.title || 'Workout-Program')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');
    const filename = `${sanitizedTitle || 'workout-program'}-lifttrove.pdf`;

    doc.save(filename);
  }

  private estimateDayDuration(exercises: ExportableExercise[]): number {
    let totalSeconds = 0;
    for (const ex of exercises) {
      const workTime = (ex.sets || 3) * 50; // avg 50s work per set
      const restTime = Math.max(0, ((ex.sets || 3) - 1)) * (ex.rest_seconds || 60);
      totalSeconds += workTime + restTime + 60; // 60s transition
    }
    return Math.max(15, Math.ceil(totalSeconds / 60));
  }

  private capitalize(str: string): string {
    if (!str) return '';
    return str
      .replace(/-/g, ' ')
      .split(' ')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  }

  resolveSplitType(
    program: DbWorkoutProgram & {
      days: DbDayWithExercises[];
    }
  ): string {
    const rawSplit = program.generator_settings?.split_type;
    const formatted = this.formatSplitType(rawSplit);
    if (formatted) return formatted;

    return this.inferSplitFromNames(
      (program.days || []).map((d) => d.day_name),
      program.title,
      program.description
    );
  }

  formatSplitType(split?: string | null): string | null {
    if (!split) return null;
    const splitMap: Record<string, string> = {
      ppl: 'Push / Pull / Legs',
      'upper-lower': 'Upper / Lower',
      'full-body': 'Full Body',
      arnold: 'Arnold Split',
      phul: 'PHUL',
      bro: 'Body Part Split',
    };
    return splitMap[split] ?? this.capitalize(split);
  }

  inferSplitFromNames(
    dayNamesList: string[],
    title?: string | null,
    description?: string | null
  ): string {
    const dayNames = dayNamesList.join(' ').toLowerCase();
    const titleAndDesc = `${title || ''} ${description || ''}`.toLowerCase();

    if (dayNames.includes('push') && dayNames.includes('pull')) {
      return 'Push / Pull / Legs';
    }
    if (dayNames.includes('upper') && dayNames.includes('lower')) {
      return 'Upper / Lower';
    }
    if (dayNames.includes('full body') || titleAndDesc.includes('full body')) {
      return 'Full Body';
    }
    if (titleAndDesc.includes('arnold') || dayNames.includes('arnold')) {
      return 'Arnold Split';
    }
    if (titleAndDesc.includes('phul') || dayNames.includes('phul')) {
      return 'PHUL';
    }
    if (titleAndDesc.includes('push') && titleAndDesc.includes('pull')) {
      return 'Push / Pull / Legs';
    }
    if (titleAndDesc.includes('upper') && titleAndDesc.includes('lower')) {
      return 'Upper / Lower';
    }
    if (
      (dayNames.includes('chest') || dayNames.includes('back')) &&
      dayNames.includes('leg')
    ) {
      return 'Body Part Split';
    }

    if (dayNamesList.length === 1 || dayNamesList.length === 2) {
      return 'Full Body';
    }

    return 'Custom Split';
  }

  cleanDayName(name: string): string {
    if (!name) return '';
    return name
      .replace(/^(monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|wed|thu|fri|sat|sun)[\s:\-]+/i, '')
      .trim();
  }

  resolveAssignedWeekdays(
    dayNamesList: string[],
    scheduleDays?: string[] | null,
    selectedDays?: string[] | null
  ): string[] {
    const dayNormalizeMap: Record<string, string> = {
      mon: 'Monday',
      monday: 'Monday',
      tue: 'Tuesday',
      tuesday: 'Tuesday',
      wed: 'Wednesday',
      wednesday: 'Wednesday',
      thu: 'Thursday',
      thursday: 'Thursday',
      fri: 'Friday',
      friday: 'Friday',
      sat: 'Saturday',
      saturday: 'Saturday',
      sun: 'Sunday',
      sunday: 'Sunday',
    };

    const standardScheduleDistributions: Record<number, string[]> = {
      1: ['Wednesday'],
      2: ['Monday', 'Thursday'],
      3: ['Monday', 'Wednesday', 'Friday'],
      4: ['Monday', 'Tuesday', 'Thursday', 'Friday'],
      5: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
      6: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
      7: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
    };

    const prefixedDays = dayNamesList.map((name) => {
      const match = name.match(/^(monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|wed|thu|fri|sat|sun)[\s:\-]+/i);
      return match ? (dayNormalizeMap[match[1].toLowerCase()] ?? null) : null;
    });

    if (prefixedDays.every((d) => d !== null)) {
      return prefixedDays as string[];
    }

    const rawSchedule = (scheduleDays?.length ? scheduleDays : selectedDays) ?? [];
    if (rawSchedule.length >= dayNamesList.length) {
      return rawSchedule.slice(0, dayNamesList.length).map((d) => dayNormalizeMap[d.toLowerCase()] ?? d);
    }

    const count = Math.min(7, Math.max(1, dayNamesList.length));
    return standardScheduleDistributions[count] || standardScheduleDistributions[3];
  }

  /**
   * Export athlete workout history and PRs as a clean printable PDF report.
   */
  async exportWorkoutHistoryReport(
    athleteName: string,
    summary: {
      totalWorkouts: number;
      totalVolume: number;
      totalSets: number;
      totalDurationMinutes: number;
      totalPrs: number;
    },
    prs: DbUserExercisePr[],
    workouts: DbWorkoutLog[],
    unit: 'kg' | 'lbs' = 'kg'
  ): Promise<void> {
    await this.withLoadingOverlay(() => {
      const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 14;
    const contentWidth = pageWidth - margin * 2;
    let y = margin;

    // 1. Header Banner (Dark gold LiftTrove brand)
    doc.setFillColor(30, 30, 46);
    doc.roundedRect(margin, y, contentWidth, 24, 2, 2, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(229, 177, 58);
    doc.text('LIFTTROVE', margin + 6, y + 9);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(255, 255, 255);
    doc.text('Athlete Training History & Performance Report', margin + 6, y + 16);

    const dateStr = new Date().toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
    doc.setFontSize(8.5);
    doc.setTextColor(176, 176, 200);
    doc.text(`Athlete: ${athleteName || 'Athlete'}`, pageWidth - margin - 6, y + 9, { align: 'right' });
    doc.text(`Report Date: ${dateStr}`, pageWidth - margin - 6, y + 16, { align: 'right' });

    y += 30;

    // 2. Summary Metric Boxes (4 columns)
    const boxW = (contentWidth - 9) / 4;
    const boxH = 16;
    const statsArr = [
      { label: 'WORKOUTS', val: `${summary.totalWorkouts}` },
      { label: 'VOLUME LIFTED', val: `${summary.totalVolume.toLocaleString()} ${unit}` },
      { label: 'SETS LOGGED', val: `${summary.totalSets}` },
      { label: 'ALL-TIME PRs', val: `${summary.totalPrs}` },
    ];

    statsArr.forEach((st, idx) => {
      const bx = margin + idx * (boxW + 3);
      doc.setFillColor(245, 245, 248);
      doc.roundedRect(bx, y, boxW, boxH, 1.5, 1.5, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(120, 120, 140);
      doc.text(st.label, bx + 4, y + 5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(24, 24, 32);
      doc.text(st.val, bx + 4, y + 12);
    });

    y += boxH + 8;

    // 3. Personal Records Table
    if (prs.length > 0) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(24, 24, 32);
      doc.text('Personal Records (All-Time PRs)', margin, y);
      y += 3;

      const prRows = prs.map((pr) => {
        const dt = pr.best_weight_date ? new Date(pr.best_weight_date) : null;
        const dateLabel =
          dt && !Number.isNaN(dt.getTime())
            ? dt.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
            : '-';
        return [
          pr.exercise_name,
          `${pr.best_weight} ${pr.unit} (${pr.best_weight_reps} reps)`,
          `${pr.best_e1rm} ${pr.unit}`,
          dateLabel,
        ];
      });

      autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin },
        head: [['Exercise', 'Heaviest Lift', 'Estimated 1RM', 'Date Achieved']],
        body: prRows,
        theme: 'striped',
        headStyles: {
          fillColor: [30, 30, 46],
          textColor: [229, 177, 58],
          fontSize: 8.5,
          fontStyle: 'bold',
        },
        styles: {
          fontSize: 8,
          cellPadding: 2.5,
          textColor: [30, 30, 40],
        },
        alternateRowStyles: {
          fillColor: [250, 250, 253],
        },
      });

      y = (doc as any).lastAutoTable.finalY + 8;
    }

    // 4. Workout Logs Table
    if (workouts.length > 0) {
      if (y > pageHeight - 45) {
        doc.addPage();
        y = margin;
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(24, 24, 32);
      doc.text('Completed Workout Logs', margin, y);
      y += 3;

      const workoutRows = workouts.map((w) => {
        const dStr = new Date(w.completed_at).toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        });
        const durationMin = Math.round(w.duration_seconds / 60);
        const exCount = Array.isArray(w.sets) ? w.sets.length : 0;
        return [
          dStr,
          w.program_title,
          w.day_name,
          `${durationMin} min`,
          `${Number(w.total_volume).toLocaleString()} ${w.unit}`,
          `${w.completed_sets} sets (${exCount} exercises)`,
        ];
      });

      autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin },
        head: [['Date', 'Program', 'Routine', 'Duration', 'Volume', 'Sets Completed']],
        body: workoutRows,
        theme: 'striped',
        headStyles: {
          fillColor: [30, 30, 46],
          textColor: [229, 177, 58],
          fontSize: 8.5,
          fontStyle: 'bold',
        },
        styles: {
          fontSize: 7.5,
          cellPadding: 2.5,
          textColor: [30, 30, 40],
        },
        alternateRowStyles: {
          fillColor: [250, 250, 253],
        },
      });
    }

    // Page numbers on all pages
    const totalPages = doc.internal.pages.length - 1;
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(140, 140, 155);
      doc.text(
        `LiftTrove Training Logbook • Page ${i} of ${totalPages}`,
        pageWidth / 2,
        pageHeight - 6,
        { align: 'center' }
      );
    }

    doc.save(`lifttrove_progress_report_${new Date().toISOString().slice(0, 10)}.pdf`);
    });
  }
}
