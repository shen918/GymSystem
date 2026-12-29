// 提交包已含编译结果。修改 app.jsx 后安装 typescript@5.8.3 再运行 node build.cjs。
const ts=require(process.env.GYM_TYPESCRIPT||'typescript'),fs=require('fs')
const result=ts.transpileModule(fs.readFileSync('app.jsx','utf8'),{compilerOptions:{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2020},fileName:'app.jsx',reportDiagnostics:true})
if(result.diagnostics.length)throw Error(result.diagnostics.map(x=>x.messageText))
fs.writeFileSync('web/app.js',result.outputText)
