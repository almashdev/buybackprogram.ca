'use client';
/** Print the page, or save it as a PDF from the print dialog (the dispute pack). */
export function PrintButton({ label = 'Print or save as PDF', className = 'pb' }: { label?: string; className?: string }) {
  return <button type="button" className={className} onClick={() => window.print()}>{label}</button>;
}
