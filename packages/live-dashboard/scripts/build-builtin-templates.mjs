import { createRequire } from 'node:module'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
const require=createRequire(import.meta.url)
const {templates}=require('../examples/analysis-templates/analysis-template-content.cjs')
const {html}=require('../examples/analysis-templates/analysis-template-html.cjs')
const {readTemplateCover}=await import('./template-covers.mjs')
const {resourceV2Schema}=require('../dist/lib/library/resource-contract.js')
const {encodePackage,reference}=require('../dist/lib/library/archive.js')
const {sha256}=require('../dist/lib/library/resource-json.js')
const blueprints=require('../src/lib/library/catalog-blueprints.json')
const output=new URL('../dist/builtin-templates/',import.meta.url), verify=process.argv.includes('--verify')
if(!verify)await mkdir(output,{recursive:true})
for(const spec of templates){
 const entry=blueprints.find(e=>e.key==='analysis-template-'+spec.key),title=entry.translations['zh-Hans'].title
 const license={identifier:'MIT',attribution:'Xpert authored analysis templates'},dataLicense={identifier:'CC0-1.0',attribution:'Xpert synthetic demonstration data'}
 const header={schema:'xpert.library.resource',formatVersion:2,version:'1.1.0',locale:'zh-Hans',categories:entry.categories,tags:[],license,provenance:{kind:'synthetic',description:'Original synthetic demonstration data. One complete row per declared grain; derived metrics are recomputed in the dashboard. See template methodology for units, cohort rules and limitations.'},dependencies:[],assets:[]}
 const columns=spec.fields.map(([key,label,logicalType])=>({key,label,logicalType,nullable:false,role:logicalType==='string'?'dimension':'measure'}))
 const rows=spec.rows.map(row=>Object.fromEntries(columns.map((c,i)=>[c.key,row[i]]))),bytes=Buffer.from(JSON.stringify(rows))
 const hash=createHash('sha256').update('xpert-template-demo/'+spec.key).digest('hex'),datasetId=`${hash.slice(0,8)}-${hash.slice(8,12)}-5${hash.slice(13,16)}-a${hash.slice(17,20)}-${hash.slice(20,32)}`
 const asset={id:'data',sha256:sha256(bytes),size:bytes.length,mimeType:'application/json',fileName:spec.key+'.json',purpose:'data',license:dataLicense}
 const dataset=resourceV2Schema.parse({...header,logicalId:datasetId,kind:'public-dataset',title:title+' · 演示数据',description:header.provenance.description,license:dataLicense,assets:[asset],content:{dataAssetId:'data',format:'json',readerOptions:{encoding:'utf-8',rowsPath:[]},columns,statistics:{rowCount:rows.length}}})
 const art=await readTemplateCover(spec,title),image={id:'cover',sha256:sha256(art),size:art.length,mimeType:'image/png',fileName:entry.key+'.png',purpose:'cover',license}
 const document=Buffer.from(html(spec)),page={id:'page',sha256:sha256(document),size:document.length,mimeType:'text/html',fileName:spec.key+'.html',purpose:'document',license}
 const template=resourceV2Schema.parse({...header,version:'1.3.0',logicalId:entry.logicalId,kind:'analysis-template',catalogKey:entry.key,title,description:entry.translations['zh-Hans'].description,translations:Object.fromEntries(Object.entries(entry.translations).map(([locale,{title,description}])=>[locale,{title,description}])),assets:[image,page],presentation:{coverAssetId:'cover'},dependencies:[{...reference(dataset),alias:'demo',kind:'public-dataset'}],content:{inputSlots:[{key:'data',grain:spec.grain,fields:columns.map(c=>({role:c.key,label:c.label,logicalType:c.logicalType,nullable:false,required:true}))}],parameters:[],metrics:[{key:'methodology',label:spec.title,unit:'',definition:spec.method}],presentation:{type:'html',documentAssetId:'page'},requirements:{skills:[{name:'live-dashboard',required:true}],plugins:[],capabilities:[]}}})
 const archive=encodePackage({roots:[reference(template)],resources:[template,dataset],blobs:new Map([[asset.sha256,bytes],[image.sha256,art],[page.sha256,document]])}),path=new URL(entry.key+'.zip',output)
 if(verify){if(!(await readFile(path)).equals(archive))throw Error('Stale template '+entry.key)}else await writeFile(path,archive)
}
if((await readdir(output)).length!==templates.length)throw Error('Unexpected template assets')
console.log(`${verify?'Verified':'Built'} ${templates.length} analysis templates with demo datasets`)
