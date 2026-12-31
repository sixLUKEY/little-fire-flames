import { jsPDF } from 'jspdf';
import { HIGHEST_SCORE, type Report } from './report';

const INK = '#2e211c';
const MUTED = '#715f55';
const LINE = '#ebdccc';
const BERRY = '#a53c3e';
const LEAF = '#637f1d';
const EMPTY = '#f1e4d6';

const LEFT = 20;
const RIGHT = 190;
const BOTTOM = 277;

/** Draws the report sheet on A4 pages. Long comments wrap and continue on the next page. */
export function drawReport(report: Report, logo?: string): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const text = (
    value: string | string[],
    x: number,
    y: number,
    size = 10.5,
    colour = INK,
    bold = false,
    align: 'left' | 'right' = 'left',
  ) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(colour);
    doc.text(value, x, y, { align });
  };
  const wrap = (value: string, width: number, size: number, bold = false): string[] => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    return doc.splitTextToSize(value, width);
  };
  const rule = (y: number, colour = LINE, width = 0.25) => {
    doc.setDrawColor(colour);
    doc.setLineWidth(width);
    doc.line(LEFT, y, RIGHT, y);
  };

  doc.setFillColor(BERRY);
  doc.rect(0, 0, 210, 3, 'F');
  if (logo) doc.addImage(logo, 'PNG', LEFT, 14, 15, 13.3);
  const nameX = logo ? LEFT + 19 : LEFT;
  text('Little Fire Flames', nameX, 20, 14, INK, true);
  text('Pre-Primary School', nameX, 25.5, 9.5, MUTED);
  text(report.title, RIGHT, 20, 11.5, INK, true, 'right');
  text(report.dates, RIGHT, 25.5, 9.5, MUTED, false, 'right');
  rule(32);

  const child = wrap(report.child, RIGHT - LEFT, 21, true);
  text(child, LEFT, 45, 21, INK, true);
  let y = 45 + (child.length - 1) * 8.5 + 6;
  text(`Student ID ${report.studentId}`, LEFT, y, 9.5, MUTED);
  y += 9;
  text(`Scores go up to ${HIGHEST_SCORE}`, LEFT, y, 9, MUTED);
  if (report.earlier) {
    doc.setFillColor(BERRY);
    doc.circle(LEFT + 36, y - 1, 0.7, 'F');
    text(`Score in ${report.earlier}`, LEFT + 38.5, y, 9, MUTED);
  }
  y += 4;

  const room = (height: number) => {
    if (y + height <= BOTTOM) return;
    doc.addPage();
    y = 20;
  };

  for (const subject of report.subjects) {
    const name = wrap(subject.name, 92, 11.5, true);
    const comment = subject.comment ? wrap(subject.comment, RIGHT - LEFT - 10, 10.5) : [];
    room(8 + name.length * 5 + Math.min(comment.length, 3) * 5 + 4);
    rule(y);
    y += 8;
    text(name, LEFT, y, 11.5, INK, true);
    if (subject.score === null) {
      text('Not scored this term', RIGHT, y, 9.5, MUTED, false, 'right');
    } else {
      for (let step = 1; step <= HIGHEST_SCORE; step++) {
        const x = 118 + step * 6;
        doc.setFillColor(step <= subject.score ? LEAF : EMPTY);
        doc.roundedRect(x, y - 3, 5, 3.4, 0.7, 0.7, 'F');
        if (step === subject.before) {
          doc.setFillColor(BERRY);
          doc.circle(x + 2.5, y + 2, 0.7, 'F');
        }
      }
      text(`${subject.score} out of ${HIGHEST_SCORE}`, RIGHT, y, 10, INK, true, 'right');
    }
    y += name.length * 5 + 1.5;
    for (const line of comment) {
      room(5);
      text(line, LEFT, y);
      y += 5;
    }
    y += 2.5;
  }

  if (report.average !== null) {
    room(18);
    rule(y, INK, 0.5);
    text('Average', LEFT, y + 7, 11, INK, true);
    text(report.averageOf, LEFT, y + 12, 9, MUTED);
    text(`${report.average} out of ${HIGHEST_SCORE}`, RIGHT, y + 8, 13, INK, true, 'right');
    rule(y + 16, INK, 0.5);
  }
  return doc;
}

export async function downloadReport(report: Report): Promise<void> {
  drawReport(report, await flame()).save(report.fileName);
}

/** The school’s flame as a PNG. The report is complete without it. */
async function flame(): Promise<string | undefined> {
  try {
    const image = new Image();
    image.src = 'art/flame.webp';
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    canvas.getContext('2d')!.drawImage(image, 0, 0);
    return canvas.toDataURL('image/png');
  } catch {
    return undefined;
  }
}
