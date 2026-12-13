import * as React from 'react'
import { Button, ChevronLeft, ChevronRight, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@xpert-ai/plugin-shadcn-ui'
import { display, fieldName, i18n, t } from './i18n'
import type { Field, Row } from './protocol'

const pageSize = 12

export function DataGrid({ title, fields, rows, measure }: { title: string; fields: Field[]; rows: Row[]; measure?: string }) {
  const [page, setPage] = React.useState(0)
  const start = page * pageSize
  const end = Math.min(rows.length, start + pageSize)
  const numeric = fields.map(({ field }) => field === measure || typeof rows.find(row => row[field] != null)?.[field] === 'number')
  if (!rows.length) return <div className="empty">{t('empty')}</div>
  return <div className="dataset">
    <Table aria-label={title}>
      <TableHeader><TableRow>{fields.map((field, index) =>
        <TableHead key={field.field} data-number={numeric[index]}>{fieldName(field)}</TableHead>
      )}</TableRow></TableHeader>
      <TableBody>{rows.slice(start, end).map((row, index) =>
        <TableRow key={start + index}>{fields.map(({ field }, column) =>
          <TableCell key={field} data-number={numeric[column]}>{display(row[field])}</TableCell>
        )}</TableRow>
      )}</TableBody>
    </Table>
    {rows.length > pageSize && <footer>
      <span>{t('rows', { first: i18n.number(start + 1), last: i18n.number(end), total: i18n.number(rows.length) })}</span>
      <Button size="icon-sm" variant="outline" disabled={!start} aria-label={t('previous')} onClick={() => setPage(page - 1)}><ChevronLeft/></Button>
      <Button size="icon-sm" variant="outline" disabled={end === rows.length} aria-label={t('next')} onClick={() => setPage(page + 1)}><ChevronRight/></Button>
    </footer>}
  </div>
}
