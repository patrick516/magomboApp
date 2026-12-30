// lib/utils/pdf_export.dart
//
// Shared PDF builder for pastoral exports: church logo header, filter line,
// and a simple table. Uses the `printing` package's share/print sheet.

import 'package:flutter/services.dart' show rootBundle;
import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:printing/printing.dart';

import '../models/prayer_request.dart';
import '../models/testimony.dart';

const _churchName = 'Magombo New Jerusalem Temple';
const _churchSubtitle = 'Assemblies of God';

Future<pw.ImageProvider?> _loadLogo() async {
  try {
    final bytes = await rootBundle.load('assets/images/logo.jpeg');
    return pw.MemoryImage(bytes.buffer.asUint8List());
  } catch (_) {
    return null;
  }
}

String _generatedStamp() {
  final now = DateTime.now();
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  final date = '${now.day} ${months[now.month - 1]} ${now.year}';
  final time = '${now.hour.toString().padLeft(2, '0')}:${now.minute.toString().padLeft(2, '0')}';
  return '$date $time';
}

Future<void> _export({
  required String title,
  String? statusFilterLabel,
  required List<String> headers,
  required List<List<String>> rows,
}) async {
  final logo = await _loadLogo();
  final doc = pw.Document();

  doc.addPage(
    pw.MultiPage(
      pageFormat: PdfPageFormat.a4,
      margin: const pw.EdgeInsets.all(36),
      footer: (context) => pw.Container(
        alignment: pw.Alignment.centerRight,
        child: pw.Text(
          'Page ${context.pageNumber} of ${context.pagesCount}',
          style: const pw.TextStyle(fontSize: 8, color: PdfColors.grey600),
        ),
      ),
      build: (context) => [
        pw.Row(
          crossAxisAlignment: pw.CrossAxisAlignment.center,
          children: [
            if (logo != null) ...[
              pw.Container(
                width: 54,
                height: 54,
                child: pw.Image(logo, fit: pw.BoxFit.contain),
              ),
              pw.SizedBox(width: 12),
            ],
            pw.Column(
              crossAxisAlignment: pw.CrossAxisAlignment.start,
              children: [
                pw.Text(
                  _churchName,
                  style: pw.TextStyle(
                    fontSize: 16,
                    fontWeight: pw.FontWeight.bold,
                    color: PdfColors.indigo900,
                  ),
                ),
                pw.Text(
                  _churchSubtitle,
                  style: const pw.TextStyle(fontSize: 10, color: PdfColors.grey700),
                ),
              ],
            ),
          ],
        ),
        pw.SizedBox(height: 8),
        pw.Divider(color: PdfColors.amber600, thickness: 1.5),
        pw.SizedBox(height: 14),
        pw.Text(
          title,
          style: pw.TextStyle(
            fontSize: 15,
            fontWeight: pw.FontWeight.bold,
            color: PdfColors.indigo900,
          ),
        ),
        pw.SizedBox(height: 4),
        pw.Row(
          mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
          children: [
            pw.Text(
              statusFilterLabel != null ? 'Filter: $statusFilterLabel' : '',
              style: const pw.TextStyle(fontSize: 9, color: PdfColors.grey700),
            ),
            pw.Text(
              'Generated: ${_generatedStamp()}',
              style: const pw.TextStyle(fontSize: 9, color: PdfColors.grey700),
            ),
          ],
        ),
        pw.SizedBox(height: 12),
        if (rows.isEmpty)
          pw.Text(
            'No records for this filter.',
            style: const pw.TextStyle(fontSize: 10, color: PdfColors.grey600),
          )
        else
          pw.TableHelper.fromTextArray(
            headers: headers,
            data: rows,
            headerStyle: pw.TextStyle(
              fontSize: 9,
              fontWeight: pw.FontWeight.bold,
              color: PdfColors.white,
            ),
            headerDecoration: const pw.BoxDecoration(color: PdfColors.indigo900),
            cellStyle: const pw.TextStyle(fontSize: 9),
            cellAlignment: pw.Alignment.centerLeft,
            cellPadding: const pw.EdgeInsets.symmetric(horizontal: 6, vertical: 4),
            oddRowDecoration: const pw.BoxDecoration(color: PdfColors.grey100),
          ),
      ],
    ),
  );

  await Printing.layoutPdf(onLayout: (_) async => doc.save());
}

Future<void> exportPrayerRequestsPdf(
  List<PrayerRequest> rows, {
  String? statusFilterLabel,
}) async {
  String statusLabel(String status) => switch (status) {
        'NEW' => 'New',
        'CHECKED' => 'Prayer list',
        'PRAYED_FOR' => 'Done',
        _ => status,
      };

  await _export(
    title: 'Prayer Requests',
    statusFilterLabel: statusFilterLabel,
    headers: ['Date', 'From', 'Request', 'Status', 'Prayer item with'],
    rows: rows
        .map((r) => [
              r.createdAt != null ? _dateOnly(r.createdAt!) : '',
              r.isAnonymous || r.requesterName == null || r.requesterName!.isEmpty
                  ? 'Anonymous'
                  : r.requesterName!,
              r.message,
              statusLabel(r.status),
              r.claimedBy ?? '',
            ])
        .toList(),
  );
}

Future<void> exportTestimoniesPdf(
  List<Testimony> rows, {
  String? statusFilterLabel,
}) async {
  await _export(
    title: 'Testimonies',
    statusFilterLabel: statusFilterLabel,
    headers: ['Date', 'Author', 'Testimony'],
    rows: rows
        .map((t) => [
              t.createdAt != null ? _dateOnly(t.createdAt!) : '',
              t.isAnonymous || t.authorName == null || t.authorName!.isEmpty
                  ? 'Anonymous'
                  : t.authorName!,
              t.message,
            ])
        .toList(),
  );
}

String _dateOnly(String iso) {
  final date = DateTime.parse(iso).toLocal();
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  return '${date.day} ${months[date.month - 1]} ${date.year}';
}