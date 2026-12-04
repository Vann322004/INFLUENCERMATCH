import { chromium } from 'playwright';
import { preview } from 'vite';
import assert from 'node:assert/strict';
const server=await preview({preview:{host:'127.0.0.1',port:0}});
let browser;
try {
 browser=await chromium.launch({channel:'msedge',headless:true});
 const page=await browser.newPage();
 const calls=[];page.on('pageerror',e=>console.error(e.message));
 await page.route('**/api/v1/**',async route=>{
   const path=new URL(route.request().url()).pathname;
   calls.push(path);
   if(path.endsWith('/file'))return route.fulfill({contentType:'application/pdf',body:'%PDF-1.4\n%%EOF'});
   const data=path.endsWith('/preview')?{campaign:'Chiến dịch demo',brand:'Brand demo',contact:'a***@example.test',expectedVersion:3}:path.endsWith('/verify-otp')?{session:'test-session'}:{};
   return route.fulfill({json:{success:true,data}});
 });
 await page.goto(server.resolvedUrls.local[0]+'contracts/sign#token=test-link');
 await page.getByText('Chiến dịch demo').waitFor();
 assert.equal(await page.locator('iframe').count(),0);
 await page.getByRole('button',{name:'Gửi mã OTP'}).click();
 await page.getByLabel('Mã OTP').fill('123456');
 await page.getByRole('button',{name:'Xác thực email để đọc PDF'}).click();
 await page.getByTitle('Hợp đồng cần ký').waitFor();
 await page.getByRole('button',{name:'Tôi đã đọc và xác nhận ký'}).click();
 await page.getByText('Đã ghi nhận chữ ký của bạn.').waitFor({timeout:5000}).catch(async e=>{console.log(page.url(),calls,await page.locator('body').innerText());throw e;});
 assert.ok(calls.indexOf('/api/v1/contracts/guest/file')>calls.indexOf('/api/v1/contracts/guest/verify-otp'));
 console.log('Guest browser flow passed');
} finally {await browser?.close();await server.close();}
