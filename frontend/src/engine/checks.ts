export const checks = ['inconsistent', 'missing', 'repeat', 'constant', 'outlier', 'equal'] as const
export type Check = (typeof checks)[number]
