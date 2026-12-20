'use client';

import { createContext, useContext } from 'react';

export const FeedbackContext = createContext<(message: string, destination: string) => void>(() => {});
export const useFeedback = () => useContext(FeedbackContext);
