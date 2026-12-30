import {readFileSync,writeFileSync} from 'node:fs';
const assets=['index.html','scooters.css','scooters.mjs'];
writeFileSync(new URL('./assets.mjs',import.meta.url),['HTML','CSS','JS'].map((key,i)=>'export const '+key+' = '+JSON.stringify(readFileSync(new URL(assets[i],import.meta.url),'utf8'))+';').join('\n'));
