import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  cn,
  isDev,
  getVariantLetter,
  cronRadioOptions,
  convertCronToVariables,
  cronScheduleToReadable,
  filterOptions,
  getStatuses,
  TabBtn,
  configOption,
} from '@/utils/common';

describe('cn (classnames utility)', () => {
  it('should merge class names correctly', () => {
    expect(cn('foo', 'bar')).toBe('foo bar');
  });

  it('should handle conditional classes', () => {
    expect(cn('foo', false && 'bar', 'baz')).toBe('foo baz');
  });

  it('should merge tailwind classes correctly', () => {
    expect(cn('px-2 py-1', 'px-4')).toBe('py-1 px-4');
  });

  it('should handle arrays of classes', () => {
    expect(cn(['foo', 'bar'], 'baz')).toBe('foo bar baz');
  });

  it('should handle undefined and null', () => {
    expect(cn('foo', undefined, null, 'bar')).toBe('foo bar');
  });

  it('should handle empty strings', () => {
    expect(cn('foo', '', 'bar')).toBe('foo bar');
  });
});

describe('isDev', () => {
  it('should be a boolean', () => {
    expect(typeof isDev).toBe('boolean');
  });
});

describe('getVariantLetter', () => {
  it('should return A for index 0', () => {
    expect(getVariantLetter(0)).toBe('A');
  });

  it('should return B for index 1', () => {
    expect(getVariantLetter(1)).toBe('B');
  });

  it('should return Z for index 25', () => {
    expect(getVariantLetter(25)).toBe('Z');
  });

  it('should return AA for index 26', () => {
    expect(getVariantLetter(26)).toBe('AA');
  });

  it('should return BB for index 27', () => {
    expect(getVariantLetter(27)).toBe('BB');
  });

  it('should return AAA for index 52', () => {
    expect(getVariantLetter(52)).toBe('AAA');
  });

  it('should handle large indices', () => {
    expect(getVariantLetter(78)).toBe('AAAA');
  });
});

describe('cronRadioOptions', () => {
  it('should have all expected options', () => {
    expect(cronRadioOptions.not_scheduled).toBe('No Schedule');
    expect(cronRadioOptions.daily).toBe('Every Day');
    expect(cronRadioOptions.weekly).toBe('Every Week');
    expect(cronRadioOptions.monthly).toBe('Every Month');
  });
});

describe('convertCronToVariables', () => {
  it('should return null for empty cron expression', () => {
    expect(convertCronToVariables('', null)).toBe(null);
  });

  it('should parse daily schedule correctly', () => {
    const result = convertCronToVariables('cron(30 14 * * ? *)', 'UTC');
    expect(result?.newSelectedOption).toBe('Every Day');
    expect(result?.newSelectedHour).toBe('2');
    expect(result?.newSelectedMinute).toBe('30');
    expect(result?.newSelectedAmPm).toBe('PM');
  });

  it('should parse weekly schedule correctly', () => {
    const result = convertCronToVariables('cron(0 9 ? * MON,WED,FRI *)', 'UTC');
    expect(result?.newSelectedOption).toBe('Every Week');
    expect(result?.newSelectedDaysOfWeek).toContain('Mon');
    expect(result?.newSelectedDaysOfWeek).toContain('Wed');
    expect(result?.newSelectedDaysOfWeek).toContain('Fri');
  });

  it('should parse monthly schedule correctly', () => {
    const result = convertCronToVariables('cron(0 10 15 * ? *)', 'UTC');
    expect(result?.newSelectedOption).toBe('Every Month');
    expect(result?.newSelectedDayOfMonth).toBe('15');
  });

  it('should handle AM times correctly', () => {
    const result = convertCronToVariables('cron(0 9 * * ? *)', 'UTC');
    expect(result?.newSelectedHour).toBe('9');
    expect(result?.newSelectedAmPm).toBe('AM');
  });

  it('should handle midnight correctly', () => {
    const result = convertCronToVariables('cron(0 0 * * ? *)', 'UTC');
    expect(result?.newSelectedHour).toBe('12');
    expect(result?.newSelectedAmPm).toBe('AM');
  });

  it('should handle noon correctly', () => {
    const result = convertCronToVariables('cron(0 12 * * ? *)', 'UTC');
    expect(result?.newSelectedHour).toBe('12');
    expect(result?.newSelectedAmPm).toBe('PM');
  });

  it('should pad minutes with leading zero', () => {
    const result = convertCronToVariables('cron(5 9 * * ? *)', 'UTC');
    expect(result?.newSelectedMinute).toBe('05');
  });

  it('should include timezone in result', () => {
    const result = convertCronToVariables('cron(0 9 * * ? *)', 'America/New_York');
    expect(result?.timezone).toBe('America/New_York');
  });
});

describe('cronScheduleToReadable', () => {
  it('should return "Not Scheduled" for empty schedule', () => {
    expect(cronScheduleToReadable('', 'UTC')).toBe('Not Scheduled');
  });

  it('should format daily schedule correctly', () => {
    const result = cronScheduleToReadable('cron(30 14 * * ? *)', 'UTC');
    expect(result).toContain('every day at');
    expect(result).toContain('2:30');
    expect(result).toContain('PM');
  });

  it('should format weekly schedule correctly', () => {
    const result = cronScheduleToReadable('cron(0 9 ? * MON,WED *)', 'UTC');
    expect(result).toContain('every');
    expect(result).toContain('Mon');
    expect(result).toContain('Wed');
    expect(result).toContain('at');
  });

  it('should format monthly schedule correctly', () => {
    const result = cronScheduleToReadable('cron(0 10 15 * ? *)', 'UTC');
    expect(result).toContain('on day 15');
    expect(result).toContain('of each month');
    expect(result).toContain('10:00');
  });
});

describe('filterOptions', () => {
  it('should have all expected filter options', () => {
    expect(filterOptions).toHaveLength(8);
  });

  it('should have View all option with include=false', () => {
    const viewAll = filterOptions.find((opt) => opt.label === 'View all');
    expect(viewAll?.include).toBe(false);
  });

  it('should have Failed option with include=true', () => {
    const failed = filterOptions.find((opt) => opt.label === 'Failed');
    expect(failed?.include).toBe(true);
    expect(failed?.status).toBe('Fail');
  });

  it('should have Passed option with include=true', () => {
    const passed = filterOptions.find((opt) => opt.label === 'Passed');
    expect(passed?.include).toBe(true);
    expect(passed?.status).toBe('Pass');
  });

  it('should have all expected status options', () => {
    const labels = filterOptions.map((opt) => opt.label);
    expect(labels).toContain('View all');
    expect(labels).toContain('Failed');
    expect(labels).toContain('Passed');
    expect(labels).toContain('Mixed');
    expect(labels).toContain('Running');
    expect(labels).toContain('Stopped');
    expect(labels).toContain('Skipped');
    expect(labels).toContain('Error');
  });
});

describe('getStatuses', () => {
  it('should return array of statuses where include is true', () => {
    expect(getStatuses).toContain('Fail');
    expect(getStatuses).toContain('Pass');
    expect(getStatuses).toContain('Mixed');
    expect(getStatuses).toContain('Running');
    expect(getStatuses).toContain('Stopped');
    expect(getStatuses).toContain('Skipped');
    expect(getStatuses).toContain('Error');
  });

  it('should not include View all', () => {
    expect(getStatuses).not.toContain('View all');
  });

  it('should have 7 statuses', () => {
    expect(getStatuses).toHaveLength(7);
  });
});

describe('TabBtn', () => {
  it('should have two options', () => {
    expect(TabBtn).toHaveLength(2);
  });

  it('should contain expected values', () => {
    // First element contains "Suite" and "default" (may have curly apostrophe)
    expect(TabBtn[0]).toMatch(/Suite.s default/);
    expect(TabBtn[1]).toBe('Custom');
  });
});

describe('configOption', () => {
  it('should have all expected configuration options', () => {
    expect(configOption.most_recent_same_environment).toBe('most_recent_same_environment');
    expect(configOption.most_recent_different_environment).toBe('most_recent_different_environment');
    expect(configOption.specific_suite_run).toBe('specific_suite_run');
  });
});
