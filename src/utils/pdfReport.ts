import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { AnalyticsSnapshotResponse, PowerBiMetadataResponse } from '../../shared/types';
import { fmtInrExact, fmtNumber, fmtPct, fmtPValue } from './format';

export function downloadCfoPdfReport(snap: AnalyticsSnapshotResponse) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 40;
  let y = 40;

  // Header band
  doc.setFillColor(12, 22, 43);
  doc.rect(0, 0, pageWidth, 86, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('ZIPTTO NIGHT OWL ANALYTICS', margin, 36);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(199, 210, 254);
  doc.text('Executive CFO Report — Are Late-Night Orders Making or Losing Money?', margin, 54);
  doc.setFontSize(8.5);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Source: ${snap.datasetMeta.sourceLabel ?? 'Dataset Pending'}   |   Generated: ${new Date().toISOString().slice(0, 10)}`,
    margin,
    70
  );

  y = 110;
  doc.setTextColor(15, 23, 42);

  // Verdict Banner
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 54, 4, 4, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(37, 99, 235);
  doc.text(`RECOMMENDATION: ${snap.cfoReport?.decision ?? 'PENDING'}`, margin + 12, y + 18);
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(12);
  doc.text(snap.cfoReport?.decisionTitle ?? 'Awaiting Dataset Upload', margin + 12, y + 36);
  y += 72;

  // Executive Summary
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('1. Executive Summary', margin, y);
  y += 14;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  const summaryLines = doc.splitTextToSize(
    snap.cfoReport?.executiveSummary ?? 'No summary available.',
    pageWidth - margin * 2
  );
  doc.text(summaryLines, margin, y);
  y += summaryLines.length * 12 + 12;

  // Night vs Day Unit Economics Table
  if (snap.segmentComparison.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text('2. Financial Performance — Night vs Day (Since Launch)', margin, y);
    y += 8;

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      styles: { fontSize: 8, cellPadding: 4.5 },
      headStyles: { fillColor: [12, 22, 43], textColor: 255 },
      head: [['Segment', 'Orders', 'Share', 'Net GMV', 'Net Rev', 'Rider Cost', 'Store Ovh', 'Total CM', 'CM/Order']],
      body: snap.segmentComparison.map((s) => [
        s.segment,
        fmtNumber(s.orders),
        fmtPct(s.sharePct, 1),
        fmtInrExact(s.netGmv),
        fmtInrExact(s.netRevenue),
        fmtInrExact(s.riderCost),
        fmtInrExact(s.nightStoreCost),
        fmtInrExact(s.contributionMargin),
        fmtInrExact(s.cmPerOrder),
      ]),
    });
    y = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y + 60) + 18;
  }

  // City Performance Table
  if (snap.cityMetrics.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text('3. City-Wise Night Profitability', margin, y);
    y += 8;

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      styles: { fontSize: 8, cellPadding: 4.5 },
      headStyles: { fillColor: [37, 99, 235], textColor: 255 },
      head: [['Rank', 'City', 'Net GMV', 'Night Orders', 'Store-Nights', 'Zero-Ord SN', 'Night CM', 'Night CM/Ord']],
      body: snap.cityMetrics.map((c) => [
        c.rank,
        c.city,
        fmtInrExact(c.netGmv),
        fmtNumber(c.nightOrders),
        fmtNumber(c.storeNights),
        fmtNumber(c.zeroOrderStoreNights),
        fmtInrExact(c.nightContributionMargin),
        fmtInrExact(c.nightCmPerOrder),
      ]),
    });
    y = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y + 80) + 18;
  }

  // Experiment Summary
  if (snap.experiment?.available && snap.experiment.treatment && snap.experiment.control) {
    if (y > 620) {
      doc.addPage();
      y = 48;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text('4. Free-Delivery Experiment Findings (Customer-Level)', margin, y);
    y += 8;
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      styles: { fontSize: 8, cellPadding: 4.5 },
      headStyles: { fillColor: [99, 102, 241], textColor: 255 },
      head: [['Arm', 'Assigned Users', 'Night Orders', 'Orders/User', 'Conversion', 'Night AOV', 'CM/User']],
      body: [snap.experiment.treatment, snap.experiment.control].map((g) => [
        g.label,
        fmtNumber(g.assignedUsers),
        fmtNumber(g.nightOrders),
        g.nightOrdersPerUser.toFixed(4),
        fmtPct(g.conversionRatePct),
        fmtInrExact(g.nightAov),
        fmtInrExact(g.cmPerAssignedUser),
      ]),
    });
    y = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y + 60) + 12;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    const expNote = doc.splitTextToSize(
      `Volume Lift: ${snap.experiment.relativeLiftPct?.toFixed(2) ?? 'N/A'}% (Welch t-test p=${fmtPValue(snap.experiment.ordersPerUserTest?.pValue)}). ${snap.experiment.profitabilityVerdict}`,
      pageWidth - margin * 2
    );
    doc.text(expNote, margin, y);
    y += expNote.length * 11 + 14;
  }

  // Key Insights
  if (snap.cfoReport?.keyInsights?.length) {
    if (y > 620) {
      doc.addPage();
      y = 48;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text('5. Three Key Business Insights', margin, y);
    y += 14;
    doc.setFontSize(8.5);
    for (const ins of snap.cfoReport.keyInsights) {
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(`• ${ins.title}`, margin, y);
      y += 11;
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(51, 65, 85);
      const lines = doc.splitTextToSize(`${ins.evidence} ${ins.implication}`, pageWidth - margin * 2 - 12);
      doc.text(lines, margin + 10, y);
      y += lines.length * 11 + 6;
    }
    y += 6;
  }

  // Action Plan
  if (snap.cfoReport?.actionPlan?.length) {
    if (y > 660) {
      doc.addPage();
      y = 48;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text('6. Recommended 90-Day Action Plan', margin, y);
    y += 8;
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      styles: { fontSize: 8, cellPadding: 4.5 },
      headStyles: { fillColor: [12, 22, 43], textColor: 255 },
      head: [['Phase', 'Recommended Action', 'Target KPI']],
      body: snap.cfoReport.actionPlan.map((a) => [a.phase, a.action, a.targetMetric]),
    });
  }

  // Footer
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Ziptto Night Owl Analytics — Confidential Executive Brief   ·   Page ${i} of ${pageCount}`,
      margin,
      doc.internal.pageSize.getHeight() - 20
    );
  }

  doc.save('ziptto_night_owl_cfo_report.pdf');
}

export async function downloadDataQualityPdfReport(snap: AnalyticsSnapshotResponse) {
  const cr = snap.cleaningReport;
  if (!cr) return;

  // Fetch independent raw-file audit so PDF contains 100% independently recomputed evidence
  let audit: any = null;
  try {
    const resp = await fetch('/api/export/data-quality-json');
    if (resp.ok) {
      const json = await resp.json();
      audit = json.independentAudit ?? null;
    }
  } catch {
    audit = null;
  }

  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 32;
  const lastY = () => ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 100);
  const ensureSpace = (needed: number, currentY: number) => {
    if (currentY + needed > pageHeight - 36) {
      doc.addPage();
      return 38;
    }
    return currentY;
  };

  // Header band
  doc.setFillColor(12, 22, 43);
  doc.rect(0, 0, pageWidth, 82, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('INDEPENDENT DATA QUALITY VALIDATION REPORT', margin, 34);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(199, 210, 254);
  doc.text('Ziptto Night Owl Analytics — Recomputed Directly from Original Uploaded Files', margin, 51);
  doc.setFontSize(7.8);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Source: ${snap.datasetMeta.sourceLabel ?? 'Dataset'}  |  Range: ${cr.minDateIst ?? 'N/A'} to ${cr.maxDateIst ?? 'N/A'}  |  Generated: ${new Date().toISOString().slice(0, 10)}`,
    margin,
    67
  );

  let y = 98;

  // Exact Reconciliation Equation Box
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 46, 4, 4, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(16, 185, 129);
  doc.text(`EXACT ROW RECONCILIATION  (DIFF = ${audit ? audit.finalCounts.reconciliationDiff : cr.reconciliationDiff})`, margin + 10, y + 16);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(15, 23, 42);
  const formula = audit
    ? audit.finalCounts.reconciliationFormula
    : `${fmtNumber(cr.originalOrderRows)} raw = ${fmtNumber(cr.finalCleanedDeliveredAll16Weeks)} delivered + ${fmtNumber(cr.uniqueRefundRows)} refunds + ${fmtNumber(cr.nonDeliveredRowsExcluded)} cancelled + ${fmtNumber(cr.testOrdersRemoved)} test + ${fmtNumber(cr.duplicateRowsRemoved)} duplicates`;
  doc.text(formula, margin + 10, y + 33);
  y += 60;

  // 1. All 9 Raw Files Inventory + SHA-256
  if (audit?.files?.length) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text('1. Original Dataset Files (Read-Only Integrity & Row Counts)', margin, y);
    autoTable(doc, {
      startY: y + 5,
      margin: { left: margin, right: margin },
      styles: { fontSize: 7, cellPadding: 3.4 },
      headStyles: { fillColor: [12, 22, 43], textColor: 255 },
      head: [['File', 'Size (Bytes)', 'Data Rows', 'Lines', 'SHA-256 (16 hex)', 'Modified (UTC)']],
      body: audit.files.map((f: any) => [
        f.file,
        fmtNumber(f.sizeBytes),
        f.dataRows !== null ? fmtNumber(f.dataRows) : '-',
        f.lineCount !== null ? fmtNumber(f.lineCount) : '-',
        f.sha256Prefix,
        String(f.lastModifiedUtc).slice(0, 19),
      ]),
    });
    y = lastY() + 14;
  }

  // 2. Before / After Table
  y = ensureSpace(130, y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('2. Before-and-After Cleaning Summary', margin, y);
  autoTable(doc, {
    startY: y + 5,
    margin: { left: margin, right: margin },
    styles: { fontSize: 7.2, cellPadding: 3.6 },
    headStyles: { fillColor: [37, 99, 235], textColor: 255 },
    head: [['Metric', 'Before Cleaning', 'After Cleaning', 'Change / Notes']],
    body: (audit?.beforeAfterTable ?? cr.beforeAfterComparison).map((r: any) => [
      r.metric,
      r.before,
      r.after,
      r.change ?? r.delta ?? '',
    ]),
  });
  y = lastY() + 14;

  // 3. Raw Status + Duplicate Overlap + Test Orders
  if (audit) {
    y = ensureSpace(140, y);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('3. Raw Status, Duplicate Overlap & Test-Order Verification', margin, y);
    autoTable(doc, {
      startY: y + 5,
      margin: { left: margin, right: margin },
      styles: { fontSize: 7, cellPadding: 3.4 },
      headStyles: { fillColor: [12, 22, 43], textColor: 255 },
      head: [['Category', 'Count', 'Verification Detail']],
      body: [
        ['Raw DELIVERED', fmtNumber(audit.rawByStatus.DELIVERED || 0), `${fmtNumber(audit.rawByStatusAndTest['DELIVERED|is_test=False'] || 0)} non-test + ${fmtNumber(audit.rawByStatusAndTest['DELIVERED|is_test=True'] || 0)} test`],
        ['Raw REFUNDED', fmtNumber(audit.rawByStatus.REFUNDED || 0), `${fmtNumber(audit.refunds.uniqueRefundRows)} unique + ${fmtNumber(audit.refunds.duplicateRefundRows)} dupes`],
        ['Raw CANCELLED', fmtNumber(audit.rawByStatus.CANCELLED || 0), `${fmtNumber(audit.rawByStatusAndTest['CANCELLED|is_test=False'] || 0)} non-test + ${fmtNumber(audit.rawByStatusAndTest['CANCELLED|is_test=True'] || 0)} test`],
        ['Duplicate groups (max 2 rows/order)', fmtNumber(audit.duplicates.duplicateGroupCount), `${fmtNumber(audit.duplicates.crossStatusGroups)} cross-status · ${fmtNumber(audit.duplicates.substantiveConflictGroups)} substantive conflicts`],
        ['Dup diff: Byte-identical', fmtNumber(audit.duplicates.exactIdenticalRows), 'Exact copy across all 15 columns'],
        ['Dup diff: City spelling only', fmtNumber(audit.duplicates.onlyCitySpellingDiff), 'Resolves to same canonical city'],
        ['Dup diff: Timestamp / source only', fmtNumber(audit.duplicates.onlyTimestampSourceDiff), 'Same UTC instant (app IST vs legacy_pos UTC)'],
        ['Dup diff: Both city & timestamp/source', fmtNumber(audit.duplicates.bothCityAndTimestampSourceDiff), 'Same canonical city & UTC instant'],
        ['Unique test orders removed (is_test=True)', fmtNumber(audit.testOrders.uniqueRemoved), `${fmtNumber(audit.testOrders.uniqueDelivered)} deliv + ${fmtNumber(audit.testOrders.uniqueCancelled)} canc (${audit.testOrders.duplicateTestRows} dupes)`],
        ['Regex false positives on is_test=False', fmtNumber(audit.testOrders.regexFalsePositivesOnNonTest), 'Zero real business orders falsely flagged'],
      ],
    });
    y = lastY() + 14;
  }

  // 4. Night / Day Transition Matrix
  if (audit?.nightDayTransition?.length) {
    y = ensureSpace(100, y);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('4. Before-and-After Night/Day Classification (UTC -> IST)', margin, y);
    autoTable(doc, {
      startY: y + 5,
      margin: { left: margin, right: margin },
      styles: { fontSize: 6.9, cellPadding: 3.3 },
      headStyles: { fillColor: [99, 102, 241], textColor: 255 },
      head: [['Scope', 'Bef Night', 'Aft Night', 'Bef Day', 'Aft Day', 'D->N', 'N->D', 'Net Shift', 'Date Xings', 'Launch Xings']],
      body: audit.nightDayTransition.map((t: any) => [
        t.scope,
        fmtNumber(t.beforeNight),
        fmtNumber(t.afterNight),
        fmtNumber(t.beforeDay),
        fmtNumber(t.afterDay),
        `+${fmtNumber(t.dayToNight)}`,
        `-${fmtNumber(t.nightToDay)}`,
        `${t.netNightChange >= 0 ? '+' : ''}${fmtNumber(t.netNightChange)}`,
        fmtNumber(t.dateBoundaryCrossings),
        fmtNumber(t.preToPostLaunchCrossings),
      ]),
    });
    y = lastY() + 14;
  }

  // 5. City Standardisation (Raw Untrimmed)
  y = ensureSpace(130, y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`5. City Standardisation (${cr.cityRawDistinctCount} raw -> ${cr.cityCanonicalDistinctCount} canonical)`, margin, y);
  autoTable(doc, {
    startY: y + 5,
    margin: { left: margin, right: margin },
    styles: { fontSize: 6.9, cellPadding: 3.1 },
    headStyles: { fillColor: [12, 22, 43], textColor: 255 },
    head: [['Raw Value (JSON quoted)', 'Canonical City', 'Raw Rows', 'Changed?', 'Reason']],
    body: (audit?.cityStandardisation?.mappings ?? cr.cityCorrectionsRaw).map((c: any) => [
      JSON.stringify(c.rawValue),
      c.canonicalCity ?? c.normalizedCity,
      fmtNumber(c.rawRows ?? c.rowCount),
      c.changed === false ? 'No' : 'Yes',
      c.reason,
    ]),
  });
  y = lastY() + 14;

  // 6. Missing Values (All 15 Columns)
  if (audit?.missingValues?.length) {
    y = ensureSpace(150, y);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('6. Missing Values Audit (All 15 Columns in orders.csv)', margin, y);
    autoTable(doc, {
      startY: y + 5,
      margin: { left: margin, right: margin },
      styles: { fontSize: 6.8, cellPadding: 2.9 },
      headStyles: { fillColor: [12, 22, 43], textColor: 255 },
      head: [['Column', 'Raw Missing', '%', 'On DELIVERED', 'On REFUNDED', 'On CANCELLED']],
      body: audit.missingValues.map((m: any) => [
        m.column,
        fmtNumber(m.rawMissing),
        `${Number(m.rawMissingPct).toFixed(2)}%`,
        fmtNumber(m.onDelivered),
        fmtNumber(m.onRefunded),
        fmtNumber(m.onCancelled),
      ]),
    });
    y = lastY() + 14;
  }

  // 7. Refund Linkage & Samples
  y = ensureSpace(120, y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(
    `7. Refund Linkage (${fmtNumber(cr.refundRowsLinked)} / ${fmtNumber(cr.uniqueRefundRows)} linked, ${fmtNumber(cr.refundRowsOrphaned)} orphaned)`,
    margin,
    y
  );
  autoTable(doc, {
    startY: y + 5,
    margin: { left: margin, right: margin },
    styles: { fontSize: 6.8, cellPadding: 3.1 },
    headStyles: { fillColor: [37, 99, 235], textColor: 255 },
    head: [['Refund ID', 'Original ID', 'City', 'Refund GMV', 'Orig GMV', 'Ratio', 'Type', 'Post-Launch']],
    body: (audit?.refunds?.sampleLinks ?? cr.refundSampleLinks).map((r: any) => [
      r.refundOrderId,
      r.originalOrderId,
      r.city,
      fmtInrExact(r.refundGmvRaw ?? r.refundAmount),
      r.originalGmv !== null ? fmtInrExact(r.originalGmv) : '-',
      r.ratio !== undefined ? `${Math.round(r.ratio * 100)}%` : '-',
      r.segment ?? r.orderType,
      r.postLaunch !== undefined ? (r.postLaunch ? 'Yes' : 'No') : '-',
    ]),
  });
  y = lastY() + 14;

  // 8. Accidental Removal Proof
  y = ensureSpace(120, y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('8. Accidental Removal & Referential Integrity Proof', margin, y);
  autoTable(doc, {
    startY: y + 5,
    margin: { left: margin, right: margin },
    styles: { fontSize: 6.8, cellPadding: 3.2 },
    headStyles: { fillColor: [16, 185, 129], textColor: 255 },
    head: [['Audit Check', 'Result', 'Status', 'Evidence']],
    body: (audit?.accidentalRemovalProof ?? cr.accidentalRemovalAudit).map((a: any) => [
      a.check,
      a.result,
      String(a.status).toUpperCase(),
      a.evidence ?? a.detail,
    ]),
  });
  y = lastY() + 14;

  // 9. Unresolved Issues & Limitations
  if (audit?.unresolvedIssues?.length) {
    y = ensureSpace(110, y);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('9. Unresolved Issues & Documented Limitations', margin, y);
    autoTable(doc, {
      startY: y + 5,
      margin: { left: margin, right: margin },
      styles: { fontSize: 6.8, cellPadding: 3.2 },
      headStyles: { fillColor: [12, 22, 43], textColor: 255 },
      head: [['Severity', 'Area', 'Finding', 'Impact']],
      body: audit.unresolvedIssues.map((u: any) => [String(u.severity).toUpperCase(), u.area, u.finding, u.impact]),
    });
  }

  // Footer
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(7.2);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Ziptto Night Owl Analytics — Independent Data Quality Validation Report   ·   Page ${i} of ${pageCount}`,
      margin,
      pageHeight - 16
    );
  }

  doc.save('ziptto_data_quality_report.pdf');
}

export function downloadSqlValidationPdfReport(snap: AnalyticsSnapshotResponse) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 32;
  const lastY = () => ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 100);
  const ensureSpace = (needed: number, currentY: number) => {
    if (currentY + needed > pageHeight - 36) {
      doc.addPage();
      return 38;
    }
    return currentY;
  };

  // Header band
  doc.setFillColor(12, 22, 43);
  doc.rect(0, 0, pageWidth, 82, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('SQL ANALYSIS & VALIDATION REPORT (MYSQL 8)', margin, 34);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(199, 210, 254);
  doc.text('All 12 Business Questions — Independently Cross-Checked Against Python 3.11', margin, 51);
  doc.setFontSize(7.8);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Source: ${snap.datasetMeta.sourceLabel ?? 'Dataset'}  |  Generated: ${new Date().toISOString().slice(0, 10)}`,
    margin,
    67
  );

  // Executive Scorecard
  let y = 98;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Executive Summary Scorecard (All 12 Business Questions)', margin, y);
  autoTable(doc, {
    startY: y + 6,
    margin: { left: margin, right: margin },
    styles: { fontSize: 6.7, cellPadding: 3 },
    headStyles: { fillColor: [12, 22, 43], textColor: 255 },
    head: [['ID', 'Scope', 'Calculated Answer', 'Status']],
    body: snap.sqlQuestions.map((q) => [
      q.id,
      q.scope,
      q.answerHeadline,
      (q.validationStatus ?? 'pending').toUpperCase(),
    ]),
  });

  // Per-question detailed pages
  for (const q of snap.sqlQuestions) {
    doc.addPage();
    y = 38;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(37, 99, 235);
    doc.text(`${q.id}  ·  ${q.scope}  ·  ${(q.validationStatus ?? 'pending').toUpperCase()}`, margin, y);
    y += 14;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    const qLines = doc.splitTextToSize(q.question, pageWidth - margin * 2);
    doc.text(qLines, margin, y);
    y += qLines.length * 12 + 6;

    // Answer box
    doc.setFillColor(241, 245, 249);
    doc.roundedRect(margin, y, pageWidth - margin * 2, 40, 3, 3, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(q.answerHeadline, margin + 10, y + 17);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    const dLines = doc.splitTextToSize(q.answerDetail, pageWidth - margin * 2 - 20);
    doc.text(dLines[0] ?? '', margin + 10, y + 31);
    y += 52;

    if (q.pythonCrossCheck) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(16, 185, 129);
      const pLines = doc.splitTextToSize(`Python Cross-Check: ${q.pythonCrossCheck}`, pageWidth - margin * 2);
      doc.text(pLines, margin, y);
      y += pLines.length * 10 + 4;
    }

    if (q.bugFoundAndFixed) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.3);
      doc.setTextColor(180, 83, 9);
      const bLines = doc.splitTextToSize(`Bug Found & Fixed: ${q.bugFoundAndFixed}`, pageWidth - margin * 2);
      doc.text(bLines, margin, y);
      y += bLines.length * 9.5 + 4;
    }

    if (q.beginnerExplanation) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(15, 23, 42);
      doc.text('Beginner-Friendly Explanation', margin, y);
      y += 10;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.6);
      doc.setTextColor(51, 65, 85);
      const eLines = doc.splitTextToSize(q.beginnerExplanation, pageWidth - margin * 2);
      doc.text(eLines, margin, y);
      y += eLines.length * 10 + 6;
    }

    if (q.businessInsight) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(15, 23, 42);
      doc.text('Business Insight', margin, y);
      y += 10;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.6);
      doc.setTextColor(51, 65, 85);
      const iLines = doc.splitTextToSize(q.businessInsight, pageWidth - margin * 2);
      doc.text(iLines, margin, y);
      y += iLines.length * 10 + 8;
    }

    // SQL code block
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(15, 23, 42);
    doc.text('MySQL 8 Query', margin, y);
    y += 5;
    doc.setFont('courier', 'normal');
    doc.setFontSize(6.2);
    const sqlLines = doc.splitTextToSize(q.sql, pageWidth - margin * 2 - 14);
    const boxH = Math.min(sqlLines.length * 7.8 + 12, 260);
    y = ensureSpace(boxH + 10, y);
    doc.setFillColor(15, 23, 42);
    doc.roundedRect(margin, y, pageWidth - margin * 2, boxH, 3, 3, 'F');
    doc.setTextColor(226, 232, 240);
    doc.text(sqlLines.slice(0, 31), margin + 7, y + 10);
    y += boxH + 14;

    // Result Table
    if (q.rows.length > 0) {
      y = ensureSpace(70, y);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(15, 23, 42);
      doc.text('Actual Result Table', margin, y);
      autoTable(doc, {
        startY: y + 4,
        margin: { left: margin, right: margin },
        styles: { fontSize: 6.4, cellPadding: 2.7 },
        headStyles: { fillColor: [37, 99, 235], textColor: 255 },
        head: [q.columns],
        body: q.rows.map((r) => q.columns.map((c) => (r[c] === null || r[c] === undefined ? '-' : String(r[c])))),
      });
      y = lastY() + 10;
    }
  }

  // Footer
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(7);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Ziptto Night Owl Analytics — SQL Analysis & Validation Report (MySQL 8)   ·   Page ${i} of ${pageCount}`,
      margin,
      pageHeight - 16
    );
  }

  doc.save('ziptto_sql_validation_report.pdf');
}

export function downloadUnitEconomicsPdfReport(snap: AnalyticsSnapshotResponse) {
  const ue = snap.unitEconomics;
  if (!ue) return;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 32;
  const lastY = () => ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 100);
  const ensureSpace = (needed: number, currentY: number) => {
    if (currentY + needed > pageHeight - 36) {
      doc.addPage();
      return 38;
    }
    return currentY;
  };

  // Header band
  doc.setFillColor(12, 22, 43);
  doc.rect(0, 0, pageWidth, 82, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('UNIT ECONOMICS & PROFITABILITY REPORT', margin, 34);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(199, 210, 254);
  doc.text('Ziptto Night Owl Analytics — Revenue, Cost Structure, Store-Night Matrix & Break-Even', margin, 51);
  doc.setFontSize(7.8);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Period: ${ue.dateFrom ?? 'N/A'} to ${ue.dateTo ?? 'N/A'} (${ue.operatingDays} nights)  |  ${ue.nightEnabledStoresCount} Night Stores (${ue.totalStoreNights} Store-Nights)  |  Generated: ${new Date().toISOString().slice(0, 10)}`,
    margin,
    67
  );

  let y = 98;
  // Executive Verdict Box
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 54, 4, 4, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(ue.night.contributionMarginAdj >= 0 ? 16 : 220, ue.night.contributionMarginAdj >= 0 ? 185 : 38, ue.night.contributionMarginAdj >= 0 ? 129 : 38);
  doc.text(ue.night.contributionMarginAdj >= 0 ? 'VERDICT: PROFITABLE' : 'VERDICT: UNPROFITABLE AT NIGHT', margin + 10, y + 16);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  const verdictLines = doc.splitTextToSize(ue.businessExplanation.verdict, pageWidth - margin * 2 - 20);
  doc.text(verdictLines, margin + 10, y + 30);
  y += 68;

  // 1. P&L Comparison Table (Night vs Day vs Combined)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('1. Revenue, Cost & Contribution Margin P&L (Since Launch)', margin, y);
  autoTable(doc, {
    startY: y + 5,
    margin: { left: margin, right: margin },
    styles: { fontSize: 7, cellPadding: 3.2 },
    headStyles: { fillColor: [12, 22, 43], textColor: 255 },
    head: [['Line Item', 'Night (00–04 IST)', 'Day (04–24 IST)', 'Combined']],
    body: [
      ['Delivered Orders', fmtNumber(ue.night.orders), fmtNumber(ue.day.orders), fmtNumber(ue.combined.orders)],
      ['Gross GMV', fmtInrExact(ue.night.grossGmv), fmtInrExact(ue.day.grossGmv), fmtInrExact(ue.combined.grossGmv)],
      ['Discounts', fmtInrExact(ue.night.discounts), fmtInrExact(ue.day.discounts), fmtInrExact(ue.combined.discounts)],
      ['Delivery Fees Collected', fmtInrExact(ue.night.deliveryFees), fmtInrExact(ue.day.deliveryFees), fmtInrExact(ue.combined.deliveryFees)],
      ['Refunds GMV (linked -R)', fmtInrExact(ue.night.refundsGmv), fmtInrExact(ue.day.refundsGmv), fmtInrExact(ue.combined.refundsGmv)],
      ['Net Revenue (Refund-Adjusted)', fmtInrExact(ue.night.netRevenueAdj), fmtInrExact(ue.day.netRevenueAdj), fmtInrExact(ue.combined.netRevenueAdj)],
      ['Net Revenue (Literal cost_sheet.json)', fmtInrExact(ue.night.netRevenueLiteral), fmtInrExact(ue.day.netRevenueLiteral), fmtInrExact(ue.combined.netRevenueLiteral)],
      ['Rider Cost (hourly)', fmtInrExact(ue.night.riderCost), fmtInrExact(ue.day.riderCost), fmtInrExact(ue.combined.riderCost)],
      [`Packaging Cost (₹${ue.costInputs.packagingCostPerOrder}/ord)`, fmtInrExact(ue.night.packagingCost), fmtInrExact(ue.day.packagingCost), fmtInrExact(ue.combined.packagingCost)],
      ['Total Variable Cost', fmtInrExact(ue.night.totalVariableCost), fmtInrExact(ue.day.totalVariableCost), fmtInrExact(ue.combined.totalVariableCost)],
      ['Fixed Night Store Overhead', fmtInrExact(ue.night.totalFixedCost), '₹0.00', fmtInrExact(ue.combined.totalFixedCost)],
      ['Total Operating Cost', fmtInrExact(ue.night.totalOperatingCost), fmtInrExact(ue.day.totalOperatingCost), fmtInrExact(ue.combined.totalOperatingCost)],
      ['CM (Refund-Adjusted)', fmtInrExact(ue.night.contributionMarginAdj), fmtInrExact(ue.day.contributionMarginAdj), fmtInrExact(ue.combined.contributionMarginAdj)],
      ['CM / Order (Refund-Adjusted)', fmtInrExact(ue.night.cmPerOrderAdj), fmtInrExact(ue.day.cmPerOrderAdj), fmtInrExact(ue.combined.cmPerOrderAdj)],
      ['CM (Literal cost_sheet.json)', fmtInrExact(ue.night.contributionMarginLiteral), fmtInrExact(ue.day.contributionMarginLiteral), fmtInrExact(ue.combined.contributionMarginLiteral)],
      ['CM / Order (Literal cost_sheet.json)', fmtInrExact(ue.night.cmPerOrderLiteral), fmtInrExact(ue.day.cmPerOrderLiteral), fmtInrExact(ue.combined.cmPerOrderLiteral)],
    ],
  });
  y = lastY() + 14;

  // 2. City-Wise Profitability & Break-Even
  y = ensureSpace(130, y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('2. City-Wise Night & Day Profitability and Break-Even', margin, y);
  autoTable(doc, {
    startY: y + 5,
    margin: { left: margin, right: margin },
    styles: { fontSize: 6.7, cellPadding: 3.1 },
    headStyles: { fillColor: [37, 99, 235], textColor: 255 },
    head: [['City', 'N. Ord', 'Ord/SN', 'BE Ord/SN', 'Add. Need', 'Night CM (Adj)', 'N. CM/Ord', 'Day CM (Adj)', 'D. CM/Ord']],
    body: ue.cities.map((c) => [
      c.city,
      fmtNumber(c.nightOrders),
      c.ordersPerStoreNight.toFixed(2),
      c.breakEvenOrdersPerSnAdj?.toFixed(2) ?? '-',
      c.additionalOrdersNeededPerSnAdj !== null ? (c.additionalOrdersNeededPerSnAdj >= 0 ? `+${c.additionalOrdersNeededPerSnAdj.toFixed(2)}` : c.additionalOrdersNeededPerSnAdj.toFixed(2)) : '-',
      fmtInrExact(c.nightCmAdj),
      fmtInrExact(c.nightCmPerOrderAdj),
      fmtInrExact(c.dayCmAdj),
      fmtInrExact(c.dayCmPerOrderAdj),
    ]),
  });
  y = lastY() + 14;

  // 3. Delivery Fee Impact Cohorts
  y = ensureSpace(100, y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('3. Delivery Fee Impact on Unit Margin & Break-Even', margin, y);
  autoTable(doc, {
    startY: y + 5,
    margin: { left: margin, right: margin },
    styles: { fontSize: 7, cellPadding: 3.2 },
    headStyles: { fillColor: [99, 102, 241], textColor: 255 },
    head: [['Cohort', 'Night Orders', 'Share', 'Avg Fee', 'Avg Disc', 'Pre-Ovh CM/Ord', 'BE Ord/SN (Adj)', 'BE Ord/SN (Lit)']],
    body: ue.feeCohorts.map((f) => [
      f.cohort,
      fmtNumber(f.orders),
      fmtPct(f.shareOfNightPct, 1),
      fmtInrExact(f.avgDeliveryFee),
      fmtInrExact(f.avgDiscount),
      fmtInrExact(f.cmBeforeStorePerOrderAdj),
      f.breakEvenOrdersPerSnAdj?.toFixed(2) ?? '-',
      f.breakEvenOrdersPerSnLiteral?.toFixed(2) ?? '-',
    ]),
  });
  y = lastY() + 14;

  // 4. Store-Wise Night Profitability Ranking
  doc.addPage();
  y = 38;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(`4. Store-Wise Night Profitability Ranking (${ue.stores.length} Night-Enabled Stores; ${ue.dayOnlyStoresCount} Day-Only Excluded)`, margin, y);
  autoTable(doc, {
    startY: y + 5,
    margin: { left: margin, right: margin },
    styles: { fontSize: 6.5, cellPadding: 2.8 },
    headStyles: { fillColor: [12, 22, 43], textColor: 255 },
    head: [['Rank', 'Store', 'City', 'Orders', 'Ord/Night', 'Zero-Ord', 'BE Ord/N', 'Overhead', 'CM (Adj)', 'CM/Ord', 'CM (Lit)']],
    body: ue.stores.map((s) => [
      s.profitRank,
      s.storeId,
      s.city,
      fmtNumber(s.nightOrders),
      s.ordersPerNight.toFixed(2),
      s.zeroOrderNights,
      s.breakEvenOrdersPerNightAdj?.toFixed(2) ?? '-',
      fmtInrExact(s.nightFixedOverhead),
      fmtInrExact(s.nightCmAdj),
      fmtInrExact(s.nightCmPerOrderAdj),
      fmtInrExact(s.nightCmLiteral),
    ]),
  });
  y = lastY() + 14;

  // 5. Break-Even Sensitivity Matrix
  y = ensureSpace(160, y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('5. Break-Even & Order-Volume Sensitivity Matrix', margin, y);
  autoTable(doc, {
    startY: y + 5,
    margin: { left: margin, right: margin },
    styles: { fontSize: 6.7, cellPadding: 2.8 },
    headStyles: { fillColor: [37, 99, 235], textColor: 255 },
    head: [['Scenario', 'Ord / Store-Night', 'Projected Night Ord', 'Total CM (Adj)', 'CM / Ord (Adj)', 'Total CM (Lit)']],
    body: ue.breakEven.sensitivity.map((s) => [
      s.label,
      s.ordersPerStoreNight.toFixed(2),
      fmtNumber(s.projectedNightOrders),
      fmtInrExact(s.totalNightCmAdj),
      fmtInrExact(s.cmPerOrderAdj),
      fmtInrExact(s.totalNightCmLiteral),
    ]),
  });
  y = lastY() + 14;

  // 6. Validation Checks & Unresolved Limitations
  y = ensureSpace(150, y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('6. Validation Checks & Unresolved Accounting Assumptions', margin, y);
  autoTable(doc, {
    startY: y + 5,
    margin: { left: margin, right: margin },
    styles: { fontSize: 6.3, cellPadding: 2.7 },
    headStyles: { fillColor: [16, 185, 129], textColor: 255 },
    head: [['ID', 'Check', 'App Value', 'Reference', 'Diff', 'Status']],
    body: ue.validationChecks.map((v) => [v.id, v.metric, v.appValue, v.sqlReference, v.difference, v.status.toUpperCase()]),
  });
  y = lastY() + 12;

  y = ensureSpace(100, y);
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    styles: { fontSize: 6.4, cellPadding: 2.8 },
    headStyles: { fillColor: [180, 83, 9], textColor: 255 },
    head: [['Severity', 'Area', 'Limitation / Assumption', 'Impact']],
    body: ue.unresolvedIssues.map((u) => [u.severity.toUpperCase(), u.area, u.issue, u.impact]),
  });

  // Footer
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(7);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Ziptto Night Owl Analytics — Unit Economics & Profitability Report   ·   Page ${i} of ${pageCount}`,
      margin,
      pageHeight - 16
    );
  }

  doc.save('ziptto_unit_economics_report.pdf');
}

export function downloadExperimentPdfReport(snap: AnalyticsSnapshotResponse) {
  const r = snap.experimentReport;
  if (!r || !r.available) return;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 32;
  const lastY = () => ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 100);
  const ensureSpace = (needed: number, currentY: number) => {
    if (currentY + needed > pageHeight - 36) {
      doc.addPage();
      return 38;
    }
    return currentY;
  };

  doc.setFillColor(12, 22, 43);
  doc.rect(0, 0, pageWidth, 82, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14.5);
  doc.text('A/B EXPERIMENT & STATISTICAL VALIDATION REPORT', margin, 34);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(199, 210, 254);
  doc.text('Free-Delivery Randomized Test — Customer-Level Unit of Analysis', margin, 51);
  doc.setFontSize(7.6);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Window: ${r.dateFrom ?? 'N/A'} to ${r.dateTo ?? 'N/A'} (${r.weeksObserved} wks)  |  ${fmtNumber(r.treatment.assignedUsers)} T vs ${fmtNumber(r.control.assignedUsers)} C  |  Generated: ${new Date().toISOString().slice(0, 10)}`,
    margin,
    67
  );

  let y = 98;
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 86, 4, 4, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(
    r.financialImpact.netIncrementalCmAdj >= 0 ? 16 : 220,
    r.financialImpact.netIncrementalCmAdj >= 0 ? 185 : 38,
    r.financialImpact.netIncrementalCmAdj >= 0 ? 129 : 38
  );
  doc.text(`DECISION: ${r.recommendations.decisionTitle.toUpperCase()}`, margin + 10, y + 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.1);
  doc.setTextColor(15, 23, 42);
  const gLines = doc.splitTextToSize(r.recommendations.growthVerdict, pageWidth - margin * 2 - 20);
  doc.text(gLines.slice(0, 3), margin + 10, y + 29);
  const fLines = doc.splitTextToSize(r.recommendations.financialVerdict, pageWidth - margin * 2 - 20);
  doc.text(fLines.slice(0, 3), margin + 10, y + 57);
  y += 100;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.8);
  doc.setTextColor(15, 23, 42);
  doc.text('1. Core Experiment Metrics (Customer-Level)', margin, y);
  const t = r.treatment;
  const c = r.control;
  autoTable(doc, {
    startY: y + 5,
    margin: { left: margin, right: margin },
    styles: { fontSize: 6.9, cellPadding: 3 },
    headStyles: { fillColor: [12, 22, 43], textColor: 255 },
    head: [['Metric', 'Free Delivery (T)', 'Control (C)', 'Diff / Lift']],
    body: [
      ['Assigned Customers', fmtNumber(t.assignedUsers), fmtNumber(c.assignedUsers), String(t.assignedUsers - c.assignedUsers)],
      ['Night Orders', fmtNumber(t.nightOrders), fmtNumber(c.nightOrders), fmtNumber(t.nightOrders - c.nightOrders)],
      ['Orders / Assigned User', t.nightOrdersPerUser.toFixed(4), c.nightOrdersPerUser.toFixed(4), `${r.headline.absoluteLiftOpu >= 0 ? '+' : ''}${r.headline.absoluteLiftOpu.toFixed(4)} (${r.headline.relativeLiftPct >= 0 ? '+' : ''}${r.headline.relativeLiftPct.toFixed(2)}%)`],
      ['Conversion Rate (>=1 ord)', fmtPct(t.conversionRatePct), fmtPct(c.conversionRatePct), `${r.headline.conversionLiftPctPts >= 0 ? '+' : ''}${r.headline.conversionLiftPctPts.toFixed(2)} pp`],
      ['Repeat Rate (among converters)', fmtPct(t.repeatRateAmongConvertersPct), fmtPct(c.repeatRateAmongConvertersPct), `${r.headline.repeatRateLiftPctPts >= 0 ? '+' : ''}${r.headline.repeatRateLiftPctPts.toFixed(2)} pp`],
      ['Night AOV', fmtInrExact(t.nightAov), fmtInrExact(c.nightAov), fmtInrExact(r.headline.aovDiff)],
      ['GMV / Assigned User', fmtInrExact(t.gmvPerAssignedUser), fmtInrExact(c.gmvPerAssignedUser), fmtInrExact(r.headline.gmvPerUserDiff)],
      ['Delivery Fees Collected', fmtInrExact(t.deliveryFeesCollected), fmtInrExact(c.deliveryFeesCollected), fmtInrExact(t.deliveryFeesCollected - c.deliveryFeesCollected)],
      ['Refund Rate', fmtPct(t.refundRatePct), fmtPct(c.refundRatePct), `${r.headline.refundRateDiffPctPts >= 0 ? '+' : ''}${r.headline.refundRateDiffPctPts.toFixed(2)} pp`],
      ['Net Revenue / User (Adj)', fmtInrExact(t.netRevenuePerUserAdj), fmtInrExact(c.netRevenuePerUserAdj), fmtInrExact(r.headline.nrPerUserDiff)],
      ['Variable CM / User (Adj)', fmtInrExact(t.cmPerAssignedUserAdj), fmtInrExact(c.cmPerAssignedUserAdj), fmtInrExact(r.headline.cmPerUserDiffAdj)],
      ['Variable CM / User (Literal)', fmtInrExact(t.cmPerAssignedUserLiteral), fmtInrExact(c.cmPerAssignedUserLiteral), fmtInrExact(r.headline.cmPerUserDiffLiteral)],
    ],
  });
  y = lastY() + 14;

  y = ensureSpace(135, y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.8);
  doc.text('2. Statistical Hypothesis Tests, Effect Size, Power & MDE', margin, y);
  autoTable(doc, {
    startY: y + 5,
    margin: { left: margin, right: margin },
    styles: { fontSize: 6.2, cellPadding: 2.7 },
    headStyles: { fillColor: [37, 99, 235], textColor: 255 },
    head: [['Metric', 'Test', 'Diff', 'Stat', 'p-val', '95% CI', 'Effect', 'Power', 'MDE (80%)']],
    body: r.statisticalTests.map((s) => [
      s.metric,
      s.testName,
      s.diffLabel,
      s.statisticLabel,
      s.pValue < 0.0001 ? '<0.0001' : s.pValue.toFixed(4),
      `[${s.ci95Low}, ${s.ci95High}] ${s.ci95Unit}`,
      s.effectSizeLabel,
      `${s.achievedPowerPct.toFixed(1)}%`,
      s.mdeLabel,
    ]),
  });
  y = lastY() + 14;

  y = ensureSpace(110, y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.8);
  doc.text('3. Randomisation Balance Checks', margin, y);
  autoTable(doc, {
    startY: y + 5,
    margin: { left: margin, right: margin },
    styles: { fontSize: 6.4, cellPadding: 2.8 },
    headStyles: { fillColor: [12, 22, 43], textColor: 255 },
    head: [['Check', 'Treatment', 'Control', 'p-value', 'Status']],
    body: r.randomizationChecks.map((rc) => [
      rc.check,
      rc.treatmentValue,
      rc.controlValue,
      rc.pValue !== null ? rc.pValue.toFixed(4) : 'N/A',
      rc.status.toUpperCase(),
    ]),
  });

  doc.addPage();
  y = 38;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.8);
  doc.text('4. Weekly Experiment Trend & Novelty Decay Assessment', margin, y);
  autoTable(doc, {
    startY: y + 5,
    margin: { left: margin, right: margin },
    styles: { fontSize: 6.8, cellPadding: 3 },
    headStyles: { fillColor: [99, 102, 241], textColor: 255 },
    head: [['Week', 'Start', 'T OPU', 'C OPU', 'Lift %', 'T Conv %', 'C Conv %', 'T CM/U', 'C CM/U']],
    body: r.weekly.map((w) => [
      w.week,
      w.weekStart,
      w.treatmentOrdersPerUser.toFixed(4),
      w.controlOrdersPerUser.toFixed(4),
      `${w.liftPct >= 0 ? '+' : ''}${w.liftPct.toFixed(2)}%`,
      fmtPct(w.treatmentConvPct),
      fmtPct(w.controlConvPct),
      fmtInrExact(w.treatmentCmPerUser),
      fmtInrExact(w.controlCmPerUser),
    ]),
  });
  y = lastY() + 12;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(71, 85, 105);
  const novLines = doc.splitTextToSize(r.novelty.assessment, pageWidth - margin * 2);
  doc.text(novLines, margin, y);
  y += novLines.length * 10 + 10;

  y = ensureSpace(130, y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.8);
  doc.setTextColor(15, 23, 42);
  const fi = r.financialImpact;
  doc.text(`5. Financial Impact of Free Delivery (Normalized to ${fmtNumber(fi.normalizedArmSize)} Users)`, margin, y);
  autoTable(doc, {
    startY: y + 5,
    margin: { left: margin, right: margin },
    styles: { fontSize: 6.9, cellPadding: 3 },
    headStyles: { fillColor: [12, 22, 43], textColor: 255 },
    head: [['Line Item', 'Amount / Count']],
    body: [
      ['Expected Control Orders (normalized)', fmtNumber(Math.round(fi.expectedControlOrdersNormalized * 10) / 10)],
      ['Actual Treatment Orders', fmtNumber(fi.actualTreatmentOrders)],
      ['Incremental Orders', `+${fi.incrementalOrders.toFixed(1)}`],
      ['Fees Waived — All Treatment Orders', fmtInrExact(fi.feesWaivedAllTreatmentOrders)],
      ['Baseline Fee Loss (expected orders)', fmtInrExact(-fi.feesWaivedBaselineOrdersOnly)],
      ['Incremental Goods Margin (net of disc & ref adj)', fmtInrExact(fi.incrementalGoodsMarginNetOfDiscRef)],
      ['Incremental Rider Cost', fmtInrExact(-fi.incrementalRiderCost)],
      ['Incremental Packaging Cost', fmtInrExact(-fi.incrementalPackagingCost)],
      ['Net Incremental Variable CM (Adj)', fmtInrExact(fi.netIncrementalCmAdj)],
      ['Net Incremental Variable CM (Literal)', fmtInrExact(fi.netIncrementalCmLiteral)],
      ['Break-Even Incremental Orders Needed', fi.breakEvenIncrementalOrdersNeeded !== null ? `${fi.breakEvenIncrementalOrdersNeeded.toFixed(1)} (+${fi.breakEvenLiftPctNeeded?.toFixed(2)}% lift)` : 'N/A'],
    ],
  });
  y = lastY() + 14;

  y = ensureSpace(140, y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.8);
  doc.text('6. City & Pre-Launch Frequency Segment Breakdown', margin, y);
  autoTable(doc, {
    startY: y + 5,
    margin: { left: margin, right: margin },
    styles: { fontSize: 6.5, cellPadding: 2.8 },
    headStyles: { fillColor: [37, 99, 235], textColor: 255 },
    head: [['City / Segment', 'T Users', 'C Users', 'T OPU', 'C OPU', 'Lift %', 'CM/U Diff', 'p-val']],
    body: [
      ...r.cityBreakdown.map((x) => [x.segment, fmtNumber(x.treatmentUsers), fmtNumber(x.controlUsers), x.treatmentOpu.toFixed(4), x.controlOpu.toFixed(4), `${x.relativeLiftPct >= 0 ? '+' : ''}${x.relativeLiftPct.toFixed(2)}%`, fmtInrExact(x.cmPerUserDiff), x.opuPValue < 0.0001 ? '<0.0001' : x.opuPValue.toFixed(4)]),
      ...r.preLaunchSegments.map((x) => [x.segment, fmtNumber(x.treatmentUsers), fmtNumber(x.controlUsers), x.treatmentOpu.toFixed(4), x.controlOpu.toFixed(4), `${x.relativeLiftPct >= 0 ? '+' : ''}${x.relativeLiftPct.toFixed(2)}%`, fmtInrExact(x.cmPerUserDiff), x.opuPValue < 0.0001 ? '<0.0001' : x.opuPValue.toFixed(4)]),
    ],
  });
  y = lastY() + 14;

  y = ensureSpace(120, y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.8);
  doc.text('7. Validation Status & Unresolved Assumptions', margin, y);
  autoTable(doc, {
    startY: y + 5,
    margin: { left: margin, right: margin },
    styles: { fontSize: 6.3, cellPadding: 2.6 },
    headStyles: { fillColor: [16, 185, 129], textColor: 255 },
    head: [['ID', 'Check', 'App Value', 'Reference', 'Status']],
    body: r.validationChecks.map((v) => [v.id, v.check, v.appValue, v.reference, v.status.toUpperCase()]),
  });

  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(7);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Ziptto Night Owl Analytics — A/B Experiment Validation Report   ·   Page ${i} of ${pageCount}`,
      margin,
      pageHeight - 16
    );
  }

  doc.save('ziptto_experiment_validation_report.pdf');
}

export function downloadForecastPdfReport(snap: AnalyticsSnapshotResponse) {
  const r = snap.forecastReport;
  if (!r || !r.available) return;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 32;
  const lastY = () => ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 100);
  const ensureSpace = (needed: number, currentY: number) => {
    if (currentY + needed > pageHeight - 36) {
      doc.addPage();
      return 38;
    }
    return currentY;
  };

  doc.setFillColor(12, 22, 43);
  doc.rect(0, 0, pageWidth, 82, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14.5);
  doc.text('FORECASTING & BUSINESS SCENARIO REPORT', margin, 34);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(199, 210, 254);
  doc.text(`Champion Model: ${r.championModelName}  |  4/8/12-Week Projections & Scenarios A–J`, margin, 51);
  doc.setFontSize(7.6);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `History: ${r.dateFrom} to ${r.dateTo} (${r.postLaunchWeeks} post-launch wks)  |  Refund-Adjusted Primary Basis  |  Generated: ${new Date().toISOString().slice(0, 10)}`,
    margin,
    67
  );

  let y = 98;
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 74, 4, 4, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(12, 22, 43);
  doc.text('STRATEGIC RECOMMENDATION', margin + 10, y + 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.3);
  doc.setTextColor(15, 23, 42);
  const hlLines = doc.splitTextToSize(r.strategicRecommendation.headline, pageWidth - margin * 2 - 20);
  doc.text(hlLines.slice(0, 2), margin + 10, y + 29);
  const grLines = doc.splitTextToSize(r.strategicRecommendation.growthAnswer, pageWidth - margin * 2 - 20);
  doc.text(grLines.slice(0, 2), margin + 10, y + 50);
  y += 88;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.8);
  doc.setTextColor(15, 23, 42);
  doc.text('1. Model Comparison (Chronological Train/Test — Zero Data Leakage)', margin, y);
  autoTable(doc, {
    startY: y + 5,
    margin: { left: margin, right: margin },
    styles: { fontSize: 6.4, cellPadding: 2.8 },
    headStyles: { fillColor: [12, 22, 43], textColor: 255 },
    head: [['Model', 'Freq', 'Train', 'Test', 'MAE', 'RMSE', 'MAPE', 'Role']],
    body: r.modelComparison.map((m) => [
      m.modelName,
      m.granularity,
      m.trainPeriod,
      m.testPeriod,
      String(m.mae),
      String(m.rmse),
      `${m.mapePct}%`,
      m.isChampion ? 'CHAMPION' : 'Benchmark',
    ]),
  });
  y = lastY() + 14;

  y = ensureSpace(120, y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.8);
  doc.text('2. Demand & Profitability Forecast Horizons (Model Forecasts)', margin, y);
  autoTable(doc, {
    startY: y + 5,
    margin: { left: margin, right: margin },
    styles: { fontSize: 6.8, cellPadding: 3 },
    headStyles: { fillColor: [37, 99, 235], textColor: 255 },
    head: [['Horizon', 'Forecast Ord', '95% PI Range', 'Net Rev (Adj)', 'Op. Cost', 'CM (Adj)', 'CM (Lit)', 'Profit?']],
    body: r.horizons.map((h) => [
      `Next ${h.horizonWeeks} Wks`,
      fmtNumber(h.forecastOrders),
      `[${fmtNumber(h.ci95LowOrders)}, ${fmtNumber(h.ci95HighOrders)}]`,
      fmtInrExact(h.netRevenueAdj),
      fmtInrExact(h.totalOperatingCost),
      fmtInrExact(h.cmAdj),
      fmtInrExact(h.cmLiteral),
      h.isProfitableAdj ? 'YES' : 'NO',
    ]),
  });
  y = lastY() + 14;

  y = ensureSpace(160, y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.8);
  doc.text('3. Business Scenario Comparison (8-Week Equivalent — Hypothetical)', margin, y);
  autoTable(doc, {
    startY: y + 5,
    margin: { left: margin, right: margin },
    styles: { fontSize: 6.3, cellPadding: 2.7 },
    headStyles: { fillColor: [99, 102, 241], textColor: 255 },
    head: [['Code', 'Scenario', 'Stores', 'Orders', 'Net Rev (Adj)', 'Fixed Ovh', 'CM (Adj)', 'CM (Lit)', 'Delta vs A']],
    body: r.scenarios.map((s) => [
      s.code,
      s.name,
      String(s.activeStores),
      fmtNumber(s.orders),
      fmtInrExact(s.netRevenueAdj),
      fmtInrExact(s.fixedOverhead),
      fmtInrExact(s.cmAdj),
      fmtInrExact(s.cmLiteral),
      fmtInrExact(s.cmDeltaVsBaselineAdj),
    ]),
  });

  doc.addPage();
  y = 38;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.8);
  doc.text('4. City-Level Forecast & Operational Recommendations', margin, y);
  autoTable(doc, {
    startY: y + 5,
    margin: { left: margin, right: margin },
    styles: { fontSize: 6.4, cellPadding: 2.8 },
    headStyles: { fillColor: [12, 22, 43], textColor: 255 },
    head: [['City', 'Stores', 'Ord/SN', 'BE Ord/SN', '8w Ord', '8w CM (Adj)', 'Recommended Action']],
    body: r.cityForecasts.map((c) => [
      c.city,
      String(c.nightEnabledStores),
      c.currentOrdersPerSn.toFixed(2),
      c.breakEvenOrdersPerSnAdj?.toFixed(2) ?? '-',
      fmtNumber(c.forecast8wOrders),
      fmtInrExact(c.forecast8wCmAdj),
      c.recommendedAction,
    ]),
  });
  y = lastY() + 14;

  y = ensureSpace(160, y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.8);
  doc.text('5. Store-Level 8-Week Performance Forecast (Worst First)', margin, y);
  autoTable(doc, {
    startY: y + 5,
    margin: { left: margin, right: margin },
    styles: { fontSize: 6.2, cellPadding: 2.5 },
    headStyles: { fillColor: [37, 99, 235], textColor: 255 },
    head: [['Store', 'City', 'Hist Ord', 'Ord/N', 'BE Ord/N', 'F8w Ord', 'F8w CM (Adj)', 'F8w CM (Lit)']],
    body: r.storeForecasts.map((s) => [
      s.storeId,
      s.city,
      fmtNumber(s.historical8wOrders),
      s.currentOrdersPerNight.toFixed(2),
      s.breakEvenOrdersPerNightAdj?.toFixed(2) ?? '-',
      fmtNumber(s.forecast8wOrders),
      fmtInrExact(s.forecast8wCmAdj),
      fmtInrExact(s.forecast8wCmLiteral),
    ]),
  });
  y = lastY() + 14;

  y = ensureSpace(100, y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.8);
  doc.text('6. Validation Status & Seasonality Audit', margin, y);
  autoTable(doc, {
    startY: y + 5,
    margin: { left: margin, right: margin },
    styles: { fontSize: 6.4, cellPadding: 2.7 },
    headStyles: { fillColor: [16, 185, 129], textColor: 255 },
    head: [['ID', 'Check', 'Result', 'Status']],
    body: r.validationChecks.map((v) => [v.id, v.check, v.result, v.status.toUpperCase()]),
  });

  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(7);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Ziptto Night Owl Analytics — Forecasting & Business Scenario Report   ·   Page ${i} of ${pageCount}`,
      margin,
      pageHeight - 16
    );
  }

  doc.save('ziptto_forecast_scenario_report.pdf');
}

export function downloadPowerBiGuidePdf(
  snap: AnalyticsSnapshotResponse,
  meta: PowerBiMetadataResponse,
  filename = 'Ziptto_Implementation_Guide.pdf'
): { filename: string; sizeBytes: number; pageCount: number } {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 36;
  const contentW = pageWidth - margin * 2;
  let y = 36;

  const ensureSpace = (needed: number, curY: number) => {
    if (curY + needed > pageHeight - 40) {
      doc.addPage();
      return 40;
    }
    return curY;
  };
  const lastY = () => (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y;

  // Cover Header
  doc.setFillColor(12, 22, 43);
  doc.rect(0, 0, pageWidth, 88, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('ZIPTTO NIGHT OWL ANALYTICS', margin, 34);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(199, 210, 254);
  doc.text('Power BI Star Schema, DAX Library & 6-Page Implementation Guide', margin, 52);
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Source: ${snap.datasetMeta.sourceLabel ?? 'Validated Dataset'}   |   Generated: ${new Date().toISOString().slice(0, 10)}`,
    margin,
    70
  );

  y = 104;
  // PBIX Notice Box
  doc.setFillColor(254, 243, 199);
  doc.setDrawColor(217, 119, 6);
  doc.roundedRect(margin, y, contentW, 48, 4, 4, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(146, 64, 14);
  doc.text('IMPORTANT NOTE ON .PBIX FILES & PUBLISHING', margin + 10, y + 14);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(120, 53, 15);
  const noticeLines = doc.splitTextToSize(meta.pbixNotice, contentW - 20);
  doc.text(noticeLines, margin + 10, y + 26);
  y += 62;

  // Section 1: Star Schema Tables
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.8);
  doc.setTextColor(15, 23, 42);
  doc.text('1. Star Schema Data Model (10 Tables)', margin, y);
  autoTable(doc, {
    startY: y + 5,
    margin: { left: margin, right: margin },
    styles: { fontSize: 6.5, cellPadding: 2.8 },
    headStyles: { fillColor: [12, 22, 43], textColor: 255 },
    head: [['Table', 'Role', 'PK', 'Foreign Keys', 'Rows', 'Grain']],
    body: meta.tables.map((t) => [
      t.name,
      t.role,
      t.primaryKey,
      t.foreignKeys.join(', ') || '-',
      t.estimatedRows.toLocaleString('en-IN'),
      t.grain,
    ]),
  });
  y = lastY() + 14;

  // Section 2: Relationships
  y = ensureSpace(130, y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.8);
  doc.text('2. Relationships & Anti-Double-Counting Rules', margin, y);
  autoTable(doc, {
    startY: y + 5,
    margin: { left: margin, right: margin },
    styles: { fontSize: 6.2, cellPadding: 2.5 },
    headStyles: { fillColor: [37, 99, 235], textColor: 255 },
    head: [['From', 'Col', 'To', 'Col', 'Card.', 'Active', 'Rationale']],
    body: meta.relationships.map((r) => [
      r.fromTable,
      r.fromColumn,
      r.toTable,
      r.toColumn,
      r.cardinality,
      r.active ? 'YES' : 'NO',
      r.note,
    ]),
  });
  y = lastY() + 14;

  // Section 3: Reconciliation Audit
  y = ensureSpace(130, y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.8);
  doc.text('3. Validation & Reconciliation Audit (App vs Star Schema)', margin, y);
  autoTable(doc, {
    startY: y + 5,
    margin: { left: margin, right: margin },
    styles: { fontSize: 6.4, cellPadding: 2.6 },
    headStyles: { fillColor: [16, 185, 129], textColor: 255 },
    head: [['Metric', 'Power BI DAX', 'App Validated', 'Star Schema', 'Diff', 'Status']],
    body: meta.reconciliation.map((r) => [
      r.metric,
      r.powerBiDaxFormula,
      r.appValidatedValue,
      r.starSchemaValue,
      r.difference,
      r.status.toUpperCase(),
    ]),
  });

  // Page break for DAX Measures
  doc.addPage();
  y = 38;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.8);
  doc.setTextColor(15, 23, 42);
  doc.text('4. Validated DAX Measures Library (20 Measures — Place in _Measures)', margin, y);
  autoTable(doc, {
    startY: y + 5,
    margin: { left: margin, right: margin },
    styles: { fontSize: 6.0, cellPadding: 2.5, overflow: 'linebreak' },
    headStyles: { fillColor: [12, 22, 43], textColor: 255 },
    columnStyles: { 0: { cellWidth: 85 }, 1: { cellWidth: 55 }, 2: { cellWidth: 68 }, 3: { cellWidth: contentW - 208, font: 'courier' } },
    head: [['Measure', 'Format', 'Validated Val', 'DAX Formula']],
    body: meta.daxMeasures.map((m) => [m.name, m.format, m.validatedValue, m.formula]),
  });

  // Page break for 6-Page Dashboard Specs
  doc.addPage();
  y = 38;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.8);
  doc.setTextColor(15, 23, 42);
  doc.text('5. Six Dashboard Page Specifications', margin, y);
  y += 12;

  for (const p of meta.dashboardPages) {
    y = ensureSpace(130, y);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(37, 99, 235);
    doc.text(p.title, margin, y);
    y += 10;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.1);
    doc.setTextColor(51, 65, 85);
    const metaText = doc.splitTextToSize(
      `Objective: ${p.objective}  |  KPIs: ${p.kpis.join(', ')}  |  Slicers: ${p.slicers.join(', ')}`,
      contentW
    );
    doc.text(metaText, margin, y);
    y += metaText.length * 8.5 + 3;

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      styles: { fontSize: 6.0, cellPadding: 2.3 },
      headStyles: { fillColor: [71, 85, 105], textColor: 255 },
      head: [['Visual Type', 'Title', 'Dataset', 'Axis / Rows', 'Values']],
      body: p.visuals.map((v) => [v.visualType, v.title, v.dataset, v.axis, v.values]),
    });
    y = lastY() + 12;
  }

  // Section 6: Data Dictionary Summary & Build Steps
  doc.addPage();
  y = 38;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.8);
  doc.setTextColor(15, 23, 42);
  doc.text('6. Step-by-Step Power BI Desktop Build Guide', margin, y);
  y += 12;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(30, 41, 59);
  const steps = [
    '1. Download Ziptto_PowerBI_Data_Package.zip and extract it using Windows Extract All to a local folder.',
    '2. Open Microsoft Power BI Desktop on Windows -> Get Data -> Text/CSV and import all 10 CSV files inside star_schema/.',
    '3. Verify column data types using ziptto_data_dictionary.csv (date_key = Date, INR fields = Fixed Decimal, flags = True/False).',
    '4. Right-click DimDate -> Mark as Date Table -> select DimDate[date_key].',
    '5. In Model View, wire all 14 relationships shown in Section 2 (11 active, R12 set to 1:1 Both, keep R07, R08, R13 inactive).',
    '6. Create a blank table named _Measures via Enter Data, then paste all 20 measures from Ziptto_DAX_Measures.txt.',
    '7. Assemble Pages 1-6 per Section 5, verify KPIs against Section 3, and save as Ziptto_Night_Owl_Analytics.pbix.',
  ];
  for (const st of steps) {
    const lines = doc.splitTextToSize(st, contentW);
    doc.text(lines, margin, y);
    y += lines.length * 10 + 2;
  }
  y += 8;

  y = ensureSpace(160, y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.8);
  doc.setTextColor(15, 23, 42);
  doc.text('7. Key Data Dictionary Reference', margin, y);
  autoTable(doc, {
    startY: y + 5,
    margin: { left: margin, right: margin },
    styles: { fontSize: 6.0, cellPadding: 2.2 },
    headStyles: { fillColor: [12, 22, 43], textColor: 255 },
    head: [['Table', 'Column', 'Type', 'Role', 'Description']],
    body: meta.dataDictionary.map((d) => [d.table, d.column, d.dataType, d.keyRole, d.description]),
  });

  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(7);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Ziptto Night Owl Analytics — Power BI Implementation Guide   ·   Page ${i} of ${pageCount}`,
      margin,
      pageHeight - 16
    );
  }

  const outBlob = doc.output('blob');
  doc.save(filename);
  return { filename, sizeBytes: outBlob.size, pageCount };
}



