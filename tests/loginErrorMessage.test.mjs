import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import vm from 'node:vm';
import axios from 'axios';

// Execute the production error formatter without initializing browser sessions.
const source = readFileSync(new URL('../src/services/apiClient.ts', import.meta.url), 'utf8');
const formatter = source.slice(source.indexOf('const KNOWN_ERROR_MESSAGES'))
  .replace('export const getErrorMessage', 'const getErrorMessage')
  .replace('export function getApiErrorCodeMessage', 'function getApiErrorCodeMessage')
  .replace('export default apiClient;', '');
const context = vm.createContext({ axios });
vm.runInContext(stripTypeScriptTypes(formatter) + '\nglobalThis.formatError = getErrorMessage;', context);

const apiError = (status, detail) => new axios.AxiosError(
  `Request failed with status code ${status}`, undefined, undefined, undefined,
  { status, data: { status, code: 'UNAUTHENTICATED', title: 'Unauthenticated', detail } },
);

test('incorrect email or password displays the backend credential error in Vietnamese', () => {
  assert.equal(context.formatError(apiError(401, 'Invalid email or password')),
    'Email hoặc mật khẩu không chính xác.');
});

test('an expired session still displays the session error', () => {
  assert.equal(context.formatError(apiError(401, 'Unauthorized')),
    'Phiên đăng nhập đã hết hạn hoặc chưa được xác thực. Vui lòng đăng nhập lại.');
});

test('network failures remain distinct from incorrect login details', () => {
  assert.equal(context.formatError(new axios.AxiosError('Network Error')),
    'Không thể kết nối đến máy chủ. Hãy kiểm tra kết nối mạng rồi thử lại.');
});
