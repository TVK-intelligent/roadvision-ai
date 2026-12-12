package com.roadvision.util;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/**
 * Pure-JDK OOXML (.xlsx) workbook generator with clean formatting:
 * - Merged title banner & export timestamp subtitle
 * - Styled navy header row with bold white text & frozen top rows
 * - Alternating zebra rows with crisp borders & wrapped text
 * - Auto-fitted column widths based on actual content lengths
 * - Formula injection protection (neutralizes leading =, +, -, @)
 */
public final class SimpleXlsxExporter {

    private SimpleXlsxExporter() {}

    public static byte[] generateWorkbook(
            String sheetName,
            String titleBanner,
            String subtitle,
            List<String> headers,
            List<List<String>> rows,
            int[] minWidths,
            int[] maxWidths,
            boolean[] centerAlignCols) {
        try (ByteArrayOutputStream baos = new ByteArrayOutputStream();
             ZipOutputStream zos = new ZipOutputStream(baos, StandardCharsets.UTF_8)) {

            writeEntry(zos, "[Content_Types].xml", buildContentTypes());
            writeEntry(zos, "_rels/.rels", buildRootRels());
            writeEntry(zos, "xl/workbook.xml", buildWorkbook(sheetName));
            writeEntry(zos, "xl/_rels/workbook.xml.rels", buildWorkbookRels());
            writeEntry(zos, "xl/styles.xml", buildStyles());
            writeEntry(zos, "xl/worksheets/sheet1.xml",
                    buildSheet(titleBanner, subtitle, headers, rows, minWidths, maxWidths, centerAlignCols));

            zos.finish();
            return baos.toByteArray();
        } catch (IOException e) {
            throw new RuntimeException("Không thể tạo tệp Excel (.xlsx): " + e.getMessage(), e);
        }
    }

    private static void writeEntry(ZipOutputStream zos, String name, String content) throws IOException {
        zos.putNextEntry(new ZipEntry(name));
        zos.write(content.getBytes(StandardCharsets.UTF_8));
        zos.closeEntry();
    }

    private static String buildContentTypes() {
        return "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                + "<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\">"
                + "<Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/>"
                + "<Default Extension=\"xml\" ContentType=\"application/xml\"/>"
                + "<Override PartName=\"/xl/workbook.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml\"/>"
                + "<Override PartName=\"/xl/worksheets/sheet1.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/>"
                + "<Override PartName=\"/xl/styles.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml\"/>"
                + "</Types>";
    }

    private static String buildRootRels() {
        return "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                + "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">"
                + "<Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"xl/workbook.xml\"/>"
                + "</Relationships>";
    }

    private static String buildWorkbook(String sheetName) {
        String safeSheet = xmlEscape(sheetName != null && !sheetName.isBlank() ? sheetName : "BaoCao");
        return "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                + "<workbook xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\" "
                + "xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\">"
                + "<sheets><sheet name=\"" + safeSheet + "\" sheetId=\"1\" r:id=\"rId1\"/></sheets>"
                + "</workbook>";
    }

    private static String buildWorkbookRels() {
        return "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                + "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">"
                + "<Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\" Target=\"worksheets/sheet1.xml\"/>"
                + "<Relationship Id=\"rId2\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles\" Target=\"styles.xml\"/>"
                + "</Relationships>";
    }

    /**
     * Styles index:
     * 0 = Default
     * 1 = Title Banner (13pt bold navy, left)
     * 2 = Subtitle (10pt italic slate, left)
     * 3 = Table Header (10pt bold white on #1E3A8A, centered, wrapped, border)
     * 4 = Data cell left (white bg, border, wrapped)
     * 5 = Data cell center (white bg, border, wrapped)
     * 6 = Data cell left zebra (#F8FAFC bg, border, wrapped)
     * 7 = Data cell center zebra (#F8FAFC bg, border, wrapped)
     */
    private static String buildStyles() {
        return "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                + "<styleSheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\">"
                + "<fonts count=\"4\">"
                + "  <font><sz val=\"10\"/><color rgb=\"FF0F172A\"/><name val=\"Calibri\"/></font>"
                + "  <font><b/><sz val=\"13\"/><color rgb=\"FF1E3A8A\"/><name val=\"Calibri\"/></font>"
                + "  <font><i/><sz val=\"10\"/><color rgb=\"FF475569\"/><name val=\"Calibri\"/></font>"
                + "  <font><b/><sz val=\"10\"/><color rgb=\"FFFFFFFF\"/><name val=\"Calibri\"/></font>"
                + "</fonts>"
                + "<fills count=\"4\">"
                + "  <fill><patternFill patternType=\"none\"/></fill>"
                + "  <fill><patternFill patternType=\"gray125\"/></fill>"
                + "  <fill><patternFill patternType=\"solid\"><fgColor rgb=\"FF1E3A8A\"/><bgColor indexed=\"64\"/></patternFill></fill>"
                + "  <fill><patternFill patternType=\"solid\"><fgColor rgb=\"FFF8FAFC\"/><bgColor indexed=\"64\"/></patternFill></fill>"
                + "</fills>"
                + "<borders count=\"2\">"
                + "  <border><left/><right/><top/><bottom/><diagonal/></border>"
                + "  <border>"
                + "    <left style=\"thin\"><color rgb=\"FFCBD5E1\"/></left>"
                + "    <right style=\"thin\"><color rgb=\"FFCBD5E1\"/></right>"
                + "    <top style=\"thin\"><color rgb=\"FFCBD5E1\"/></top>"
                + "    <bottom style=\"thin\"><color rgb=\"FFCBD5E1\"/></bottom>"
                + "    <diagonal/>"
                + "  </border>"
                + "</borders>"
                + "<cellStyleXfs count=\"1\"><xf numFmtId=\"0\" fontId=\"0\" fillId=\"0\" borderId=\"0\"/></cellStyleXfs>"
                + "<cellXfs count=\"8\">"
                + "  <xf numFmtId=\"0\" fontId=\"0\" fillId=\"0\" borderId=\"0\" xfId=\"0\"/>"
                + "  <xf numFmtId=\"0\" fontId=\"1\" fillId=\"0\" borderId=\"0\" xfId=\"0\" applyFont=\"1\" applyAlignment=\"1\"><alignment horizontal=\"left\" vertical=\"center\"/></xf>"
                + "  <xf numFmtId=\"0\" fontId=\"2\" fillId=\"0\" borderId=\"0\" xfId=\"0\" applyFont=\"1\" applyAlignment=\"1\"><alignment horizontal=\"left\" vertical=\"center\"/></xf>"
                + "  <xf numFmtId=\"0\" fontId=\"3\" fillId=\"2\" borderId=\"1\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyAlignment=\"1\"><alignment horizontal=\"center\" vertical=\"center\" wrapText=\"1\"/></xf>"
                + "  <xf numFmtId=\"0\" fontId=\"0\" fillId=\"0\" borderId=\"1\" xfId=\"0\" applyBorder=\"1\" applyAlignment=\"1\"><alignment horizontal=\"left\" vertical=\"center\" wrapText=\"1\"/></xf>"
                + "  <xf numFmtId=\"0\" fontId=\"0\" fillId=\"0\" borderId=\"1\" xfId=\"0\" applyBorder=\"1\" applyAlignment=\"1\"><alignment horizontal=\"center\" vertical=\"center\" wrapText=\"1\"/></xf>"
                + "  <xf numFmtId=\"0\" fontId=\"0\" fillId=\"3\" borderId=\"1\" xfId=\"0\" applyFill=\"1\" applyBorder=\"1\" applyAlignment=\"1\"><alignment horizontal=\"left\" vertical=\"center\" wrapText=\"1\"/></xf>"
                + "  <xf numFmtId=\"0\" fontId=\"0\" fillId=\"3\" borderId=\"1\" xfId=\"0\" applyFill=\"1\" applyBorder=\"1\" applyAlignment=\"1\"><alignment horizontal=\"center\" vertical=\"center\" wrapText=\"1\"/></xf>"
                + "</cellXfs>"
                + "</styleSheet>";
    }

    private static String buildSheet(
            String titleBanner,
            String subtitle,
            List<String> headers,
            List<List<String>> rows,
            int[] minWidths,
            int[] maxWidths,
            boolean[] centerAlignCols) {
        int colCount = headers.size();
        double[] colWidths = new double[colCount];
        for (int c = 0; c < colCount; c++) {
            int maxLen = headers.get(c) != null ? headers.get(c).length() : 8;
            for (List<String> r : rows) {
                if (c < r.size() && r.get(c) != null) {
                    maxLen = Math.max(maxLen, r.get(c).length());
                }
            }
            double computed = maxLen * 1.18 + 3.5;
            double minW = (minWidths != null && c < minWidths.length) ? minWidths[c] : 12;
            double maxW = (maxWidths != null && c < maxWidths.length) ? maxWidths[c] : 42;
            colWidths[c] = Math.max(minW, Math.min(maxW, computed));
        }

        String lastColLetter = colIndexToLetter(colCount - 1);
        StringBuilder sb = new StringBuilder();
        sb.append("<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>");
        sb.append("<worksheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\">");

        // Freeze top 3 rows (Title + Subtitle + Table Header)
        sb.append("<sheetViews><sheetView workbookViewId=\"0\">")
          .append("<pane ySplit=\"3\" topLeftCell=\"A4\" activePane=\"bottomLeft\" state=\"frozen\"/>")
          .append("</sheetView></sheetViews>");

        // Auto-fitted column widths
        sb.append("<cols>");
        for (int c = 0; c < colCount; c++) {
            sb.append("<col min=\"").append(c + 1).append("\" max=\"").append(c + 1)
              .append("\" width=\"").append(String.format(java.util.Locale.US, "%.1f", colWidths[c]))
              .append("\" customWidth=\"1\"/>");
        }
        sb.append("</cols>");

        sb.append("<sheetData>");
        // Row 1: Title banner
        sb.append("<row r=\"1\" ht=\"26\" customHeight=\"1\">")
          .append(inlineStringCell("A1", sanitizeCell(titleBanner), 1))
          .append("</row>");
        // Row 2: Subtitle
        sb.append("<row r=\"2\" ht=\"20\" customHeight=\"1\">")
          .append(inlineStringCell("A2", sanitizeCell(subtitle), 2))
          .append("</row>");
        // Row 3: Table headers
        sb.append("<row r=\"3\" ht=\"26\" customHeight=\"1\">");
        for (int c = 0; c < colCount; c++) {
            String ref = colIndexToLetter(c) + "3";
            sb.append(inlineStringCell(ref, sanitizeCell(headers.get(c)), 3));
        }
        sb.append("</row>");

        // Data rows (Row 4+)
        for (int rIdx = 0; rIdx < rows.size(); rIdx++) {
            int excelRow = rIdx + 4;
            boolean zebra = (rIdx % 2 == 1);
            List<String> row = rows.get(rIdx);
            sb.append("<row r=\"").append(excelRow).append("\" ht=\"22\" customHeight=\"1\">");
            for (int c = 0; c < colCount; c++) {
                String ref = colIndexToLetter(c) + excelRow;
                String val = (c < row.size() && row.get(c) != null) ? row.get(c) : "";
                boolean isCenter = centerAlignCols != null && c < centerAlignCols.length && centerAlignCols[c];
                int styleIdx = zebra ? (isCenter ? 7 : 6) : (isCenter ? 5 : 4);
                sb.append(inlineStringCell(ref, sanitizeCell(val), styleIdx));
            }
            sb.append("</row>");
        }
        sb.append("</sheetData>");

        // AutoFilter on header row + merged title/subtitle banners
        sb.append("<autoFilter ref=\"A3:").append(lastColLetter).append(rows.size() + 3).append("\"/>");
        sb.append("<mergeCells count=\"2\">")
          .append("<mergeCell ref=\"A1:").append(lastColLetter).append("1\"/>")
          .append("<mergeCell ref=\"A2:").append(lastColLetter).append("2\"/>")
          .append("</mergeCells>");
        sb.append("</worksheet>");
        return sb.toString();
    }

    private static String inlineStringCell(String ref, String value, int styleIdx) {
        return "<c r=\"" + ref + "\" s=\"" + styleIdx + "\" t=\"inlineStr\"><is><t xml:space=\"preserve\">"
                + xmlEscape(value) + "</t></is></c>";
    }

    private static String sanitizeCell(String raw) {
        if (raw == null) return "";
        String val = raw.replace("\r\n", " ").replace('\n', ' ').replace('\r', ' ');
        if (!val.isEmpty()) {
            char first = val.charAt(0);
            if (first == '=' || first == '+' || first == '-' || first == '@') {
                val = "'" + val;
            }
        }
        return val;
    }

    private static String xmlEscape(String s) {
        if (s == null) return "";
        StringBuilder out = new StringBuilder(s.length() + 16);
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '&' -> out.append("&amp;");
                case '<' -> out.append("&lt;");
                case '>' -> out.append("&gt;");
                case '"' -> out.append("&quot;");
                case '\'' -> out.append("&apos;");
                default -> {
                    if (c >= 0x20 || c == '\t' || c == '\n' || c == '\r') {
                        out.append(c);
                    }
                }
            }
        }
        return out.toString();
    }

    private static String colIndexToLetter(int index) {
        StringBuilder sb = new StringBuilder();
        int n = index;
        while (n >= 0) {
            sb.insert(0, (char) ('A' + (n % 26)));
            n = (n / 26) - 1;
        }
        return sb.toString();
    }
}
