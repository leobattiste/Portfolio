import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const origin=(process.env.BASE_URL||'https://www.leobattiste.com').replace(/\/$/,'');
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
for(const viewport of [{width:1440,height:1100},{width:390,height:844}]){
 // Keep cross-document animations out of the functional navigation check.
 const page=await browser.newPage({viewport,reducedMotion:'reduce'});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'/?type=work');
 const card=page.locator('[data-feed-post="no-paywall"]');await card.waitFor({timeout:30000});
 assert.equal(await card.locator('a.post-title').getAttribute('href'),'/no-paywall');
 assert.equal(await card.getByRole('link',{name:'Open project: No Paywall',exact:true}).count(),1);
 assert.equal(await page.locator('.feed > article:not(.post-work)').count(),0);
 await card.scrollIntoViewIfNeeded();
 await page.waitForFunction(()=>{const img=document.querySelector('[data-feed-post="no-paywall"] img');return img?.complete&&img.naturalWidth>0});
 await page.screenshot({path:`/workspace/no-paywall-project-${viewport.width}.png`});
 // Clicking the card body must launch the tool, including on desktop.
 await card.locator('.post-caption').click();await page.waitForURL(origin+'/no-paywall');
 await page.getByLabel('Article URL').waitFor();assert.match(await page.title(),/No Paywall/);
 await page.getByRole('button',{name:'Just looking? Try an example'}).click();
 await page.getByRole('heading',{name:'The quiet art of paying attention'}).waitFor();
 assert.deepEqual(errors,[]);console.log(`PASS ${viewport.width}px: published Projects card, loaded cover, direct tool navigation, working reader.`);
 await page.close();
}
await browser.close();
