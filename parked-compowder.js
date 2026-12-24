// Compowder, parked until the build starts. Not loaded by the site.
// To bring it back, paste each piece into emilee-chen.html, then run: py build.py

// 1. PROJECTS, after StillPoint
 {id:'compowder',d:'compact',n:'Compowder',tag:'building Jan to Feb 2027',sp:['Com','powder'],one:'A makeup-compact camera, in the spirit of a certain spy cartoon, that takes four photos, shows a QR code for the digital strip, and prints on an Instax Mini Link. No laptop in the loop.',
  sx:{MCU:'ESP32-S3, ESP-IDF, FreeRTOS',Hardware:'OV2640 camera, round GC9A01 LCD, Hall-sensor lid',Flow:'Four shots, QR download, BLE print','Hard part':'An unofficial printer protocol, ported from Python to C'},
  pts:['Opens like a compact, with a Hall sensor to tell when the lid lifts, and takes four photos.','Composes the strip layout on the device, with no laptop in the loop.','Shows a QR code for the digital strip, then prints it on an Instax Mini Link over BLE.','The photobooth at the top of this site is its browser cousin.'],
  k:'ESP32-S3, ESP-IDF, FreeRTOS, OV2640, GC9A01, BLE',s:'Building January to February 2027',ph:['the compact, open','the electronics inside','a printed strip']},

// 2. ART (the drawing)
 compact:D(230,215,[[el(100,80,78,76),P],[el(100,80,58,56),L],['M62 98L108 34L128 38L74 118Z',W],['M10 172a90 32 0 0 1 180 0v14a90 32 0 0 1 -180 0Z',P],[el(100,172,90,32),M],[el(100,170,66,20),N],[el(100,168,20,8),W],['M150 172l58 18l-14 34l-58 -18Z',W],['M158 180l36 11l-7 18l-36 -11Z',L]],
  [[el(100,80,78,76),5],[el(100,80,58,56),3.5],['M10 172a90 32 0 0 1 180 0a90 32 0 0 1 -180 0',4],['M10 172v14a90 32 0 0 0 134 28M190 172v12',4.5],[el(100,170,66,20),3],[el(100,168,20,8),3],['M76 154v-8h48v8',4],[el(100,36,7),3.5],['M150 172l58 18l-14 34l-58 -18Z',4],['M158 180l36 11l-7 18l-36 -11Z',2.6],['M66 96L104 44M80 106L118 54',2.6]]),

// 3. NOTE (labels on the drawing)
compact:[[106,33,176,-14,'camera','start'],[50,104,-50,134,'screen','start'],[198,186,236,166,'your strip','middle']],

// 4. SIG (the line under the drawing)
 compact:[0,1,2,3].reduce((a,i)=>{const x=36+i*62;return a.concat([[x,0],[x,-22],[x+36,-22],[x+36,14],[x,14],[x,0],[x+36,0]])},[[0,0]]).concat([[300,0]]),

// 5. In card(), add p.d==='compact' to the list that gets 66 of padding.
// 6. WIDE.at and TALL.at: it needs a spot on the bench, so the others have to move over.
//    Its old spots were WIDE [240,93] and TALL [258,63], in a row of five.
// 7. USED: add Compowder to FreeRTOS, BLE and ESP32.
