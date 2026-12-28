import type { FormField } from './types';

export type ParamValues = Record<string, unknown>;
export type ParamErrors = Record<string, string>;

const isBlank = (v: unknown): boolean =>
  v === undefined || v === null || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && v.length === 0);

/** Client-side validation of form values against the generated fields. */
export function validateParams(fields: FormField[], values: ParamValues): ParamErrors {
  const errors: ParamErrors = {};
  for (const field of fields) {
    const v = values[field.name];
    if (isBlank(v)) {
      if (field.required) errors[field.name] = '此欄位必填';
      continue;
    }
    switch (field.type) {
      case 'string':
        if (typeof v !== 'string') errors[field.name] = '必須是文字';
        break;
      case 'number':
        if (typeof v !== 'number' || !Number.isFinite(v)) errors[field.name] = '必須是數字';
        break;
      case 'integer':
        if (typeof v !== 'number' || !Number.isFinite(v)) errors[field.name] = '必須是數字';
        else if (!Number.isInteger(v)) errors[field.name] = '必須是整數';
        break;
      case 'boolean':
        if (typeof v !== 'boolean') errors[field.name] = '必須是布林值';
        break;
      case 'array':
        if (!Array.isArray(v)) errors[field.name] = '必須是陣列';
        break;
      case 'object':
        if (typeof v !== 'object' || v === null || Array.isArray(v)) errors[field.name] = '必須是物件';
        break;
    }
    if (!errors[field.name] && field.options && !field.options.includes(String(v))) {
      errors[field.name] = '不在允許的選項中';
    }
  }
  return errors;
}
