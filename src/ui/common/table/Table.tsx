import * as React from "react";
import Table from '@mui/material/Table';
import TableCell from '@mui/material/TableCell';
import Tooltip from '@mui/material/Tooltip';
import TableSortLabel from '@mui/material/TableSortLabel';
import Checkbox from '@mui/material/Checkbox';
import TableRow from '@mui/material/TableRow';
import TableHead from '@mui/material/TableHead';
import TableBody from '@mui/material/TableBody';
import Typography from '@mui/material/Typography';
import Collapse from '@mui/material/Collapse';

import { SortDirection } from 'ui/common/table/constants';
import ErrorMessage from "ui/common/ErrorMessage";
import LoadingOverlay from "ui/common/LoadingOverlay";

export interface Column<T> {
  id: string;
  label: string;
  cell: (row: T) => JSX.Element | number | string | boolean;
  defaultSortDirection?: SortDirection;
  numeric?: boolean;
  width?: string | number;
}

interface Props<T> {
  id: string;
  page?: number;
  data: T[];
  columns: Column<T>[];
  selectedIds?: string[];
  order?: SortDirection;
  orderBy?: string;
  error?: string | JSX.Element;
  loading?: boolean;
  onSelectAll?: () => void;
  onSelect?: (id: string, direction: boolean) => void;
  isRowSelectable?: (row: T) => boolean;
  rowId: (row: T) => string;
  onSort?: (property: string) => void;
  // Renders extra content directly beneath a specific row, in its own
  // full-width table row -- for a "show detail" expansion that should
  // appear where the row is, not appended after the whole table.
  expandedRowId?: string;
  renderExpandedContent?: (row: T) => JSX.Element | null;
}

class EnhancedTable<T> extends React.Component<Props<T>, {}> {

  private getHeaderRow = () => {
    const { onSelect, onSelectAll, selectedIds, data, id } = this.props;
    const numSelected = selectedIds && selectedIds.length;
    const rowCount = data.length;

    const checkbox = (
      <TableCell padding="checkbox">
        <Checkbox
          slotProps={{ input: { "aria-label": "Select all rows" } }}
          id={`${id}-select-all`}
          color="primary"
          indeterminate={numSelected > 0 && numSelected < rowCount}
          checked={numSelected > 0 && numSelected === rowCount}
          onChange={onSelectAll}
          disabled={!Array.isArray(data) || !data.length}
        />
      </TableCell>
    )

    return (
      <TableHead>
        <TableRow>
          {
            //Display checkbox only if selectAll is possible
            onSelectAll && checkbox ||
            onSelect && <TableCell/>
          }
          {this.getHeaderCells()}
        </TableRow>
      </TableHead>
    )
  }

  private createSortHandler = (property: string) => (_event: React.ChangeEvent<EventTarget>) => {
    this.props.onSort(property);
  };

  private getHeaderCells = () => {
    const {
      id: tableId,
      columns,
      order,
      orderBy,
    } = this.props;

    return columns.map((column) => {
      const { label, id, numeric, defaultSortDirection, width } = column;
      return (
        <TableCell
          id={tableId && `${tableId}-${id}-header`}
          key={`${tableId}-${id}-header`}
          style={width && { width }}
        >
        {
          defaultSortDirection ?
            // Tooltip labels its child via aria-labelledby pointing at this
            // title text, which outranks the button's own visible text in
            // accessible-name computation -- a generic "Sort" title here
            // means every sortable column announces itself identically to
            // assistive tech (and to anything querying by accessible name).
            <Tooltip
              title={`Sort by ${label}`}
              placement={numeric ? 'bottom-end' : 'bottom-start'}
              enterDelay={300}
            >
              <TableSortLabel
                active={orderBy === id}
                direction={order}
                onClick={this.createSortHandler(id)}
              >
                {label}
              </TableSortLabel>
            </Tooltip>
          : label
        }
      </TableCell>
      )
    });
  }

  private getErrorRow = () => {
    const {
      id: tableId,
      columns,
      error,
      onSelect,
      isRowSelectable,
    } = this.props;

    return (
      <TableRow id={`${tableId}-error-row`}>
        <TableCell colSpan={onSelect ? (columns.length + 1) : columns.length}>
          <ErrorMessage error={error}/>
        </TableCell>
      </TableRow>
    )
  }

  private noDataRow = () => {
    const { columns, id: tableId, onSelect } = this.props;
    return (
      <TableRow id={`${tableId}-no-data-row`}>
        <TableCell colSpan={onSelect ? (columns.length + 1) : columns.length}>
          <Typography align="center" variant="body1">No items</Typography>
        </TableCell>
      </TableRow>
    )
  }

  private getExpandedRow = (row: T, tableRowId: string, colSpan: number) => {
    const { expandedRowId, renderExpandedContent, rowId } = this.props;
    if (!renderExpandedContent || rowId(row) !== expandedRowId) { return null; }

    const content = renderExpandedContent(row);
    if (!content) { return null; }

    return (
      <TableRow key={`${tableRowId}-detail`} id={`${tableRowId}-detail-row`}>
        <TableCell colSpan={colSpan} style={{ paddingTop: 0, paddingBottom: 0 }}>
          <Collapse in={true} timeout="auto" unmountOnExit>
            {content}
          </Collapse>
        </TableCell>
      </TableRow>
    );
  }

  private getBodyRows = () => {
    const {
      id: tableId,
      data,
      columns,
      rowId,
      selectedIds,
      onSelect,
      isRowSelectable,
    } = this.props;

    if (!Array.isArray(data) || !data.length) { return this.noDataRow(); }

    return  data.map((row) => {
      const id = rowId(row);
      const tableRowId = `${tableId}-${id}`;
      let checked = false;
      let checkbox = null;

      if (onSelect) {
        checked = selectedIds && selectedIds.includes(id);
        const checkHandler = (_event: React.ChangeEvent<HTMLInputElement>, checked: boolean) => {
          onSelect(id, checked);
        }
        checkbox = (
          <TableCell padding="checkbox">
            <Checkbox
              slotProps={{ input: { "aria-label": "Select row " + id } }}
              id={`${tableRowId}-select`}
              color="primary"
              checked={checked}
              onChange={checkHandler}
              disabled={isRowSelectable ? !isRowSelectable(row) : false}
            />
          </TableCell>
        )
      }

      return (
        <React.Fragment key={tableRowId}>
          <TableRow id={`${tableRowId}-row`}>
            {checkbox}
            {this.getBodyCells(row)}
          </TableRow>
          {this.getExpandedRow(row, tableRowId, columns.length + (checkbox ? 1 : 0))}
        </React.Fragment>
      )
    });
  }

  private getBodyCells = (row: T)  => {
    const {
      columns,
      id: tableId,
      rowId
    } = this.props;
    const tableRowId = rowId(row);

    return columns.map((column) => {
      const columnId = `${tableId}-${tableRowId}-${column.id}`;
      return (
        <TableCell
          id={columnId}
          key={columnId}
        >
          {column.cell(row)}
        </TableCell>
      )
    })
  }

  public render() {
    const { error, loading, id, data } = this.props;

    const loadingNoData = loading && !(Array.isArray(data) && data.length);

    return (
      <>
        {loading && <LoadingOverlay id={`${id}`}/>}
        <Table aria-label={id?.replace(/[-_]/g, " ")}>
          {this.getHeaderRow()}
          <TableBody>
            {
              !loadingNoData && (error ?
                this.getErrorRow()
                : this.getBodyRows())
            }
          </TableBody>
        </Table>
      </>
    );
  }
}

export default EnhancedTable;
