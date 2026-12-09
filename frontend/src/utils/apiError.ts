import axios from 'axios';
import { UI_STRINGS } from '../constants/uiStrings';
import { BackendErrorPayload } from '../types/chat';

function isString(value: unknown): value is string {
  return typeof value === UI_STRINGS.TYPEOF_STRING;
}

/**
 * Extracts the most specific error message returned by the backend API from an
 * Axios or generic error, parsing JSON text payloads when responseType is 'text'.
 */
export function extractBackendErrorMessage(
  error: unknown,
  fallbackMessage: string = UI_STRINGS.API_ERROR_NETWORK
): string {
  if (axios.isAxiosError(error)) {
    const rawData = error.response?.data as BackendErrorPayload | string | undefined;
    let payload: BackendErrorPayload | undefined;

    if (isString(rawData)) {
      try {
        payload = JSON.parse(rawData) as BackendErrorPayload;
      } catch {
        return rawData.trim() || error.message || fallbackMessage;
      }
    } else if (rawData && typeof rawData === UI_STRINGS.TYPEOF_OBJECT) {
      payload = rawData;
    }

    return (
      payload?.message ||
      payload?.details ||
      payload?.error ||
      error.message ||
      fallbackMessage
    );
  }

  if (error instanceof Error) {
    return error.message || fallbackMessage;
  }

  return fallbackMessage;
}
