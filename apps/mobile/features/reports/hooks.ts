import { useMutation } from '@tanstack/react-query';
import { createReport, type ReportInput } from './api';

/** Sending a report. Nothing is cached or listed afterwards: a report is private to the person who made it. */
export function useCreateReport() {
  return useMutation({
    mutationFn: async (i: ReportInput) => {
      const r = await createReport(i);
      if (r.error) throw r.error;
      return r.outcome;
    },
  });
}
