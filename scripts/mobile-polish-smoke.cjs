const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE, headless: true, args: ['--no-sandbox','--disable-dev-shm-usage'] });
  const base = process.env.UI_BASE_URL || 'http://127.0.0.1:4173';
  const shots = process.env.AUDIT_SCREENSHOTS;
  if (shots) fs.mkdirSync(shots, {recursive:true});
  const page = await browser.newPage({ viewport: {width:390,height:844}, isMobile:true, hasTouch:true });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const screenshot = async name => { if (shots) await page.screenshot({path:path.join(shots,name+'.png')}); };
  const visible = async locator => { await locator.waitFor({state:'visible'}); };
  const hidden = async locator => { await locator.waitFor({state:'hidden'}); };
  const routes = ['/', '/catalogue','/pos','/analytics','/purchases','/settlements','/accounting','/sales-inventory','/cash-flow','/khata','/profitability','/karobar-score','/fxtrace','/documents','/exports','/reconciliation','/marketing'];
  let checks = 0;
  try {
    await page.goto(base);
    await page.getByRole('button',{name:/Learn with a demo shop/}).click();
    await page.getByRole('button',{name:/Clothing shop/}).click();
    await visible(page.locator('.tutorial-mobile-toggle'));
    await hidden(page.locator('.tutorial-step-content'));
    assert.ok((await page.locator('.tutorial-panel').boundingBox()).height < 100);
    await page.locator('.tutorial-mobile-toggle').click();
    await visible(page.locator('.tutorial-step-content'));
    await page.getByRole('button',{name:'Next',exact:true}).click();
    await visible(page.getByRole('heading',{name:'Product Catalogue'}));
    await page.locator('.tutorial-mobile-toggle').click();
    await hidden(page.locator('.tutorial-step-content'));
    await screenshot('catalogue-390');
    await page.getByRole('button',{name:'Add product',exact:true}).click();
    await visible(page.getByRole('button',{name:'Cancel',exact:true}).first());
    await page.locator('.catalogue-add-mobile').click();
    await hidden(page.locator('#catalogue-extra-tools'));
    await page.getByRole('button',{name:'Barcode & import tools'}).click();
    await visible(page.getByRole('button',{name:'Scan barcode',exact:true}));
    await page.getByRole('button',{name:'Barcode & import tools'}).click();
    await page.getByRole('textbox',{name:/Search products by name/}).fill('kurta');
    await visible(page.getByRole('button',{name:'Men’s cotton kurta',exact:true}));
    await page.getByRole('button',{name:'Close tutorial'}).click();
    await page.goto(base+'/analytics');
    await visible(page.getByRole('button',{name:'Show filters'}));
    await hidden(page.locator('#analytics-filter-fields'));
    await screenshot('analytics-390');
    await page.getByRole('button',{name:'Show filters'}).click();
    await page.getByRole('combobox',{name:'Period'}).selectOption('all');
    await page.getByRole('button',{name:'Hide filters'}).click();
    await hidden(page.locator('#analytics-filter-fields'));
    await visible(page.getByRole('tab',{name:'Product groups',exact:true}));
    await page.goto(base);
    await visible(page.getByRole('button',{name:'Show filters'}));
    await hidden(page.locator('#dashboard-filter-fields'));
    await screenshot('dashboard-390');
    await page.getByRole('button',{name:'Show filters'}).click();
    await visible(page.locator('#dashboard-filter-fields select').first());
    await page.getByRole('button',{name:'Hide filters'}).click();
    for (const width of [320,390,430]) {
      await page.setViewportSize({width,height:844});
      for (const route of routes) {
        await page.goto(base+route);
        await visible(page.locator('.page-content h1'));
        const m = await page.evaluate(() => {
          const bar=document.querySelector('.topbar'), title=bar.querySelector('.breadcrumb strong');
          return { viewport:innerWidth, scroll:document.documentElement.scrollWidth, header:bar.getBoundingClientRect().height, titleScroll:title.scrollWidth, titleWidth:title.clientWidth };
        });
        assert.ok(m.scroll<=m.viewport+2, 'overflow at '+width+' '+route+' '+JSON.stringify(m));
        assert.ok(m.header<=78, 'header too tall at '+width+' '+route+' '+JSON.stringify(m));
        assert.ok(m.titleScroll<=m.titleWidth+2, 'title clipped at '+width+' '+route+' '+JSON.stringify(m));
        checks++;
      }
    }
    await page.setViewportSize({width:1440,height:900});
    await page.goto(base+'/analytics');
    await visible(page.locator('#analytics-filter-fields'));
    await hidden(page.locator('.mobile-filter-toggle'));
    await page.goto(base+'/catalogue');
    await visible(page.getByRole('button',{name:'Create product family',exact:true}));
    await visible(page.getByRole('button',{name:'Scan barcode',exact:true}));
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({checks, mobileWidths:[320,390,430], interactiveMobile:'passed', desktop:'passed', errors},null,2));
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exit(1)});
