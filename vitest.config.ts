import {defineConfig} from 'vitest/config'
export default defineConfig({resolve:{alias:{'@':new URL('./packages/shared',import.meta.url).pathname}},test:{include:['tests/*.test.ts']}})
