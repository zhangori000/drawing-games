/** Test data only: an answer shaped like apps/realtime/src/load/routes.ts sends it. */
export function serverAnswer(): Record<string, unknown> {
  return {
    generatedAtMs: Date.UTC(2026, 11, 5, 12),
    objects: [
      {
        name: 'library',
        label: 'Community library',
        available: true,
        perSecondNow: 12.3,
        peakSecondLastMinute: 20,
        peakSecondLastHour: 41,
        peakToday: 41,
        recentHours: [
          {
            hourStartMs: Date.UTC(2026, 11, 5, 11),
            peakPerSecond: 41,
            requests: 9000,
          },
        ],
        level: 'calm',
        percentOfSoftLimit: 1.2,
      },
    ],
    freePlan: {
      day: '2026-12-05',
      plan: 'free',
      resetsAtMs: Date.UTC(2026, 11, 6),
      items: [
        {
          name: 'rowsWritten',
          label: 'Rows written',
          used: 61234,
          cap: 100000,
          percent: 61.2,
          level: 'half',
        },
      ],
    },
    alerts: { configured: false, service: null },
    thresholds: {
      softLimitPerSecond: 1000,
      averageSeconds: 10,
      levels: [
        { level: 'watch', fromPercent: 10, fromPerSecond: 100 },
        { level: 'heads-up', fromPercent: 25, fromPerSecond: 250 },
        { level: 'wake-up', fromPercent: 50, fromPerSecond: 500 },
        { level: 'critical', fromPercent: 80, fromPerSecond: 800 },
      ],
      freePlan: [
        { level: 'half', fromPercent: 50 },
        { level: 'nearly-out', fromPercent: 80 },
      ],
      alertCooldownMinutes: 60,
    },
  }
}
