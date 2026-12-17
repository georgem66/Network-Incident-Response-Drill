import React, { useMemo, useState } from 'react';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Chip,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { ExpandMore, Storage } from '@mui/icons-material';

const TYPE_LABELS = {
  all: 'All',
  ids_alert: 'IDS alerts',
  syslog: 'Syslog',
  pcap: 'Packet capture',
  email: 'Email',
  edr: 'EDR',
};

const TYPE_SHORT = {
  ids_alert: 'IDS',
  syslog: 'Syslog',
  pcap: 'PCAP',
  email: 'Email',
  edr: 'EDR',
};

const severityColor = (severity) => {
  switch (severity) {
    case 'critical':
    case 'high':
      return 'error';
    case 'medium':
      return 'warning';
    case 'low':
      return 'info';
    default:
      return 'default';
  }
};

const formatTimestamp = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
};

const EvidenceLocker = ({ evidence = [] }) => {
  const [type, setType] = useState('all');

  const types = useMemo(() => {
    const present = [];
    for (const item of evidence) {
      if (item.type && !present.includes(item.type)) present.push(item.type);
    }
    return ['all', ...present];
  }, [evidence]);

  const filtered = type === 'all'
    ? evidence
    : evidence.filter((item) => item.type === type);

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
        <Storage fontSize="small" color="primary" />
        <Typography variant="h6">Evidence Locker</Typography>
        <Chip label={`${evidence.length} artifacts`} size="small" variant="outlined" />
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
        Inspect the collected alerts, logs, captures and endpoint detections before you choose response actions.
      </Typography>
      <ToggleButtonGroup
        value={type}
        exclusive
        size="small"
        onChange={(event, value) => value && setType(value)}
        sx={{ flexWrap: 'wrap', mb: 1.5 }}
      >
        {types.map((item) => (
          <ToggleButton key={item} value={item}>
            {TYPE_LABELS[item] || item}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>

      {filtered.length === 0 ? (
        <Typography variant="body2" color="text.secondary">No evidence artifacts of this type.</Typography>
      ) : (
        filtered.map((item) => (
          <Accordion key={item.id} disableGutters elevation={0} sx={{ border: '1px solid', borderColor: 'divider', mb: 1, borderRadius: 1 }}>
            <AccordionSummary expandIcon={<ExpandMore />}>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, width: '100%' }}>
                <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                  <Chip label={TYPE_SHORT[item.type] || item.type} size="small" color="primary" variant="outlined" />
                  {item.severity && (
                    <Chip label={item.severity} size="small" color={severityColor(item.severity)} variant="outlined" />
                  )}
                  <Typography variant="subtitle2">{item.title}</Typography>
                </Box>
                <Typography variant="caption" color="text.secondary">
                  {item.source} · {formatTimestamp(item.timestamp)}
                </Typography>
              </Box>
            </AccordionSummary>
            <AccordionDetails>
              <Box
                component="pre"
                sx={{
                  m: 0,
                  p: 1.5,
                  bgcolor: 'grey.900',
                  color: 'grey.100',
                  borderRadius: 1,
                  fontSize: 12.5,
                  lineHeight: 1.55,
                  overflowX: 'auto',
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                }}
              >
                {item.content}
              </Box>
            </AccordionDetails>
          </Accordion>
        ))
      )}
    </Box>
  );
};

export default EvidenceLocker;
