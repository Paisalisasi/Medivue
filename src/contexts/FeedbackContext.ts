'use client';

import { createContext, useContext } from 'react';

export type FeedbackPosition = 'corner' | 'center';
export const FeedbackContext = createContext<(message: string, destination: string, position?: FeedbackPosition) => void>(() => {});
export const useFeedback = () => useContext(FeedbackContext);
