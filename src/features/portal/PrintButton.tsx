'use client';
/** Print the page, or save it as a PDF from the print dialog (the dispute pack). */
export function PrintButton({ label = 'Print or save as PDF' }: { label?: string }) {
  return <button type="button" className="pb" onClick={() => window.print()}>{label}</button>;
}
