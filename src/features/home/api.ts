import Constants from 'expo-constants';

function getApiBaseUrl(): string {
  const configuredUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (configuredUrl) {
    return configuredUrl.replace(/\/+$/, '');
  }

  const hostUri = Constants.expoConfig?.hostUri;
  if (hostUri) {
    const host = hostUri.replace(/^https?:\/\//, '').split(':')[0];
    if (host) {
      return `http://${host}:3001`;
    }
  }

  return 'http://localhost:3001';
}

export const apiBaseUrl = getApiBaseUrl();

export type DemoTrip = {
  trip: {
    id: string;
    name: string;
    startDate: string;
    endDate: string;
    timeZone: string;
    version: number;
  };
  members: Array<{
    id: string;
    displayName: string;
    isOwner: boolean;
  }>;
  stops: Array<{
    id: string;
    name: string;
    dayNumber: number;
    position: number;
    scheduledAt: string | null;
    status: string;
  }>;
  expenses: Array<{
    id: string;
    title: string;
    amountVnd: number;
    payerMemberId: string;
    occurredAt: string;
    allocations: Array<{ memberId: string; amountVnd: number }>;
  }>;
};

export async function fetchDemoTrip(): Promise<DemoTrip> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    return await requestDemoTrip(controller.signal);
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error('API chưa phản hồi sau 15 giây. Hãy kiểm tra mạng và chạy pnpm start:demo trên máy tính.');
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

async function requestDemoTrip(signal: AbortSignal): Promise<DemoTrip> {
  const response = await fetch(`${apiBaseUrl}/v1/demo/trip`, { signal });
  if (!response.ok) {
    if (response.status === 404) {
      throw new Error('Không tìm thấy chuyến mẫu. Hãy chạy lệnh seed dữ liệu.');
    }
    throw new Error(`Backend trả về lỗi HTTP ${response.status}.`);
  }

  return (await response.json()) as DemoTrip;
}
