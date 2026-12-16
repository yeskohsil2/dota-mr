import ts from 'typescript-eslint'
export const fmt={singleQuote:true,semi:false,trailingComma:'none',printWidth:125,arrowParens:'avoid'}
export default [{ignores:['skills/**','**/dist/**']},...ts.configs.recommended,{rules:{'@typescript-eslint/no-unused-vars':['error',{argsIgnorePattern:'^_'}]}}]
