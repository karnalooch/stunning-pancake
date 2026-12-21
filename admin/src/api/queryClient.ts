import { QueryClient } from '@tanstack/react-query';

/** Answers of the server kept for the present session; cleared with it (nextSession). */
export const queryClient = new QueryClient();
