export interface MasanWeatherData {
  temperature: number;
  apparentTemperature: number;
  humidity: number;
  windSpeed: number;
  windDirectionDeg: number;
  windDirectionText: string;
  windGusts: number;
  observedTime: string;
  riskLevel: '낮음' | '보통' | '주의' | '경계';
  riskScore: number;
  humidityStatus: string;
  riskAdvisory: string;
}

const MASAN_HAPPO_LAT = 35.1822;
const MASAN_HAPPO_LON = 128.5678;

const COMPASS_16_KO = [
  '북',
  '북북동',
  '북동',
  '동북동',
  '동',
  '동남동',
  '남동',
  '남남동',
  '남',
  '남남서',
  '남서',
  '서남서',
  '서',
  '서북서',
  '북서',
  '북북서',
];

export function degreesToKoreanCompass(deg: number): string {
  const normalized = ((deg % 360) + 360) % 360;
  const index = Math.round(normalized / 22.5) % 16;
  return COMPASS_16_KO[index];
}

function evaluateFireRisk(
  temp: number,
  humidity: number,
  windSpeed: number,
  windGusts: number
): Pick<MasanWeatherData, 'riskLevel' | 'riskScore' | 'humidityStatus' | 'riskAdvisory'> {
  // Dryness component (0~50 pts)
  const drynessScore = Math.max(0, Math.min(50, Math.round((80 - humidity) * 0.85)));
  // Wind component (0~35 pts)
  const windScore = Math.max(0, Math.min(35, Math.round(windSpeed * 4 + Math.max(0, windGusts - 5) * 1.5)));
  // Temperature component (0~15 pts)
  const tempScore = Math.max(0, Math.min(15, Math.round((temp - 5) * 0.6)));

  const riskScore = Math.max(5, Math.min(99, drynessScore + windScore + tempScore));

  let humidityStatus = '적정';
  if (humidity < 30) {
    humidityStatus = '매우 건조';
  } else if (humidity < 45) {
    humidityStatus = '건조';
  } else if (humidity >= 65) {
    humidityStatus = '습윤 (양호)';
  }

  let riskLevel: MasanWeatherData['riskLevel'] = '낮음';
  if (riskScore >= 75 || (humidity < 30 && windSpeed >= 6)) {
    riskLevel = '경계';
  } else if (riskScore >= 55 || humidity < 35) {
    riskLevel = '주의';
  } else if (riskScore >= 35) {
    riskLevel = '보통';
  }

  let riskAdvisory = '현재 습도가 높아 산불 확산 위험은 낮은 편이나, 급경사 낙엽 및 젖은 노면 미끄럼 사고에 유의하십시오.';
  if (riskLevel === '경계') {
    riskAdvisory = '매우 건조하고 바람이 강합니다. 화기·불티 차단을 최우선으로 하고 비상 탈출로 2곳을 먼저 확보하십시오.';
  } else if (riskLevel === '주의') {
    riskAdvisory = '공기가 건조하거나 돌풍이 부는 상태입니다. 기계톱·예초기 불티 방지와 등짐펌프 근접 배치를 철저히 이행하십시오.';
  } else if (riskLevel === '보통') {
    riskAdvisory = '일반적인 산림 작업 기상입니다. 작업 반경 통제와 보호구 착용(안전모 턱끈, 안전화)을 준수하십시오.';
  }

  return {
    riskLevel,
    riskScore,
    humidityStatus,
    riskAdvisory,
  };
}

export async function fetchMasanHappoWeather(): Promise<MasanWeatherData> {
  const url =
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${MASAN_HAPPO_LAT}&longitude=${MASAN_HAPPO_LON}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,wind_direction_10m,wind_gusts_10m` +
    `&wind_speed_unit=ms&timezone=Asia%2FSeoul`;

  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), 8000);

  let response: Response;
  try {
    response = await fetch(url, { cache: 'no-store', signal: controller.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('기상 서버 응답이 지연되고 있습니다. 잠시 후 다시 시도해 주세요.');
    }
    throw err;
  } finally {
    globalThis.clearTimeout(timeoutId);
  }

  if (!response.ok) {
    throw new Error(`기상 API 응답 오류 (${response.status})`);
  }

  const data = await response.json();
  const current = data?.current;
  if (!current) {
    throw new Error('실시간 기상 데이터가 비어 있습니다.');
  }

  const rawTemp = Number(current.temperature_2m);
  const rawApparent = Number(current.apparent_temperature);
  const rawHumidity = Number(current.relative_humidity_2m);
  const rawWindSpeed = Number(current.wind_speed_10m);
  const rawWindDir = Number(current.wind_direction_10m);
  const rawWindGusts = Number(current.wind_gusts_10m);

  if (
    !Number.isFinite(rawTemp) ||
    !Number.isFinite(rawHumidity) ||
    !Number.isFinite(rawWindSpeed)
  ) {
    throw new Error('수신된 기상 수치 형식이 올바르지 않습니다.');
  }

  const temperature = rawTemp;
  const apparentTemperature = Number.isFinite(rawApparent) ? rawApparent : rawTemp;
  const humidity = Math.max(0, Math.min(100, Math.round(rawHumidity)));
  const windSpeed = Math.max(0, Number(rawWindSpeed.toFixed(1)));
  const windDirectionDeg = Number.isFinite(rawWindDir) ? rawWindDir : 0;
  const windGusts = Number.isFinite(rawWindGusts)
    ? Math.max(0, Number(rawWindGusts.toFixed(1)))
    : windSpeed;
  const windDirectionText = degreesToKoreanCompass(windDirectionDeg);

  // Format ISO time e.g. "2026-11-15T17:00" -> "17:00 기준"
  const rawTime: string = typeof current.time === 'string' ? current.time : '';
  const timePart = rawTime.includes('T') ? rawTime.split('T')[1].slice(0, 5) : '';
  const observedTime = timePart ? `${timePart} 관측` : '실시간 관측';

  const riskInfo = evaluateFireRisk(temperature, humidity, windSpeed, windGusts);

  return {
    temperature,
    apparentTemperature,
    humidity,
    windSpeed,
    windDirectionDeg,
    windDirectionText,
    windGusts,
    observedTime,
    ...riskInfo,
  };
}
