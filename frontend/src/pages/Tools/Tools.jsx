import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  FormControlLabel,
  Grid,
  InputAdornment,
  InputLabel,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  MenuItem,
  Paper,
  Select,
  Switch,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import {
  Download,
  Refresh,
  Search,
  Security,
  NetworkCheck,
  Storage,
  Visibility,
} from '@mui/icons-material';
import toast from 'react-hot-toast';
import { toolsService } from '../../services/api';

const formatTimestamp = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
};

const getSeverityColor = (severity) => {
  switch (severity?.toLowerCase()) {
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

const getLogLevelColor = (level) => {
  switch (level?.toLowerCase()) {
    case 'error':
      return 'error';
    case 'warn':
    case 'warning':
      return 'warning';
    case 'info':
      return 'info';
    default:
      return 'default';
  }
};

const downloadJson = (filename, rows) => {
  const blob = new Blob([JSON.stringify(rows, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

const Tools = () => {
  const [tabValue, setTabValue] = useState(0);
  const [alerts, setAlerts] = useState([]);
  const [packets, setPackets] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [lastLoaded, setLastLoaded] = useState(null);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [selectedPacket, setSelectedPacket] = useState(null);
  const [filters, setFilters] = useState({
    suricata: { severity: 'all' },
    wireshark: { protocol: 'all', src: '', dst: '' },
    syslog: { level: 'all', source: 'all', search: '' },
  });

  const loadSuricataData = useCallback(async () => {
    const response = await toolsService.getSuricataAlerts();
    setAlerts(response.data.data.alerts || []);
  }, []);

  const loadWiresharkData = useCallback(async () => {
    const response = await toolsService.getWiresharkData();
    const mapped = (response.data.data.packets || []).map((packet) => ({
      id: packet.id,
      time: formatTimestamp(packet.timestamp),
      src: packet.source,
      dst: packet.destination,
      protocol: packet.protocol,
      length: packet.length,
      info: packet.info,
      payload: packet.data,
    }));
    setPackets(mapped);
  }, []);

  const loadSyslogData = useCallback(async () => {
    const response = await toolsService.getSyslogData();
    const mapped = (response.data.data.logs || []).map((log) => ({
      id: log.id,
      timestamp: formatTimestamp(log.timestamp),
      level: log.level,
      source: log.service,
      host: log.host,
      message: log.message,
    }));
    setLogs(mapped);
  }, []);

  const loadTabData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (tabValue === 0) await loadSuricataData();
      if (tabValue === 1) await loadWiresharkData();
      if (tabValue === 2) await loadSyslogData();
      setLastLoaded(new Date());
    } catch (err) {
      console.error('Error loading tool data:', err);
      setError(err.response?.data?.message || 'Failed to load tool data from the backend');
    } finally {
      setLoading(false);
    }
  }, [tabValue, loadSuricataData, loadWiresharkData, loadSyslogData]);

  useEffect(() => {
    loadTabData();
  }, [loadTabData]);

  useEffect(() => {
    if (!autoRefresh || tabValue !== 2) return undefined;
    const interval = setInterval(loadSyslogData, 15000);
    return () => clearInterval(interval);
  }, [autoRefresh, tabValue, loadSyslogData]);

  const filteredAlerts = useMemo(
    () => alerts.filter((alert) => filters.suricata.severity === 'all' || alert.severity === filters.suricata.severity),
    [alerts, filters.suricata.severity]
  );

  const filteredPackets = useMemo(() => {
    const { protocol, src, dst } = filters.wireshark;
    return packets.filter((packet) => {
      if (protocol !== 'all' && packet.protocol?.toUpperCase() !== protocol.toUpperCase()) return false;
      if (src && !packet.src?.toLowerCase().includes(src.toLowerCase())) return false;
      if (dst && !packet.dst?.toLowerCase().includes(dst.toLowerCase())) return false;
      return true;
    });
  }, [packets, filters.wireshark]);

  const filteredLogs = useMemo(() => {
    const { level, source, search } = filters.syslog;
    const term = search.trim().toLowerCase();
    return logs.filter((log) => {
      if (level !== 'all' && log.level !== level) return false;
      if (source !== 'all' && log.source !== source) return false;
      if (term && ![log.message, log.host, log.source].some((field) => field?.toLowerCase().includes(term))) {
        return false;
      }
      return true;
    });
  }, [logs, filters.syslog]);

  const exportData = (toolName, rows) => {
    downloadJson(`${toolName.toLowerCase()}-export.json`, rows);
    toast.success(`${toolName}: exported ${rows.length} record${rows.length === 1 ? '' : 's'}`);
  };

  const updateFilter = (section, patch) => {
    setFilters((prev) => ({ ...prev, [section]: { ...prev[section], ...patch } }));
  };

  const TabPanel = ({ children, value, index }) => (
    <div hidden={value !== index}>{value === index && <Box>{children}</Box>}</div>
  );

  return (
    <Box>
      <Alert severity="info" sx={{ mb: 3 }}>
        Sample reference data for practice. Scenario-specific evidence is inside each drill's Evidence Locker.
      </Alert>
      <Paper sx={{ p: 3, mb: 3 }}>
        <Typography variant="h4" gutterBottom>
          Security Tools Integration
        </Typography>
        <Typography variant="body1" color="text.secondary">
          Analyze sample IDS alerts, packet captures and system logs returned by the backend tool endpoints.
        </Typography>
      </Paper>

      {error && (
        <Alert
          severity="error"
          sx={{ mb: 2 }}
          action={
            <Button color="inherit" size="small" startIcon={<Refresh />} onClick={loadTabData}>
              Retry
            </Button>
          }
        >
          {error}
        </Alert>
      )}

      <Card>
        <Tabs value={tabValue} onChange={(event, value) => setTabValue(value)} sx={{ borderBottom: 1, borderColor: 'divider' }}>
          <Tab icon={<Security />} label="Suricata IDS" />
          <Tab icon={<NetworkCheck />} label="Wireshark" />
          <Tab icon={<Storage />} label="Syslog Viewer" />
        </Tabs>

        <TabPanel value={tabValue} index={0}>
          <Box sx={{ p: 3 }}>
            <Grid container spacing={2} sx={{ mb: 3 }}>
              <Grid item xs={12} md={6}>
                <Typography variant="h6" gutterBottom>
                  Suricata IDS Alerts
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Sample intrusion detection alerts from <code>GET /api/tools/suricata</code>
                </Typography>
              </Grid>
              <Grid item xs={12} md={6}>
                <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                  <FormControl size="small" sx={{ minWidth: 120 }}>
                    <InputLabel id="suricata-severity-label">Severity</InputLabel>
                    <Select
                      labelId="suricata-severity-label"
                      value={filters.suricata.severity}
                      label="Severity"
                      onChange={(event) => updateFilter('suricata', { severity: event.target.value })}
                    >
                      <MenuItem value="all">All</MenuItem>
                      <MenuItem value="high">High</MenuItem>
                      <MenuItem value="medium">Medium</MenuItem>
                      <MenuItem value="low">Low</MenuItem>
                    </Select>
                  </FormControl>
                  <Button variant="outlined" startIcon={<Refresh />} onClick={loadTabData} disabled={loading}>
                    Refresh
                  </Button>
                  <Button
                    variant="outlined"
                    startIcon={<Download />}
                    onClick={() => exportData('Suricata', filteredAlerts)}
                  >
                    Export
                  </Button>
                </Box>
              </Grid>
            </Grid>
            <TableContainer component={Paper} variant="outlined">
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Timestamp</TableCell>
                    <TableCell>Severity</TableCell>
                    <TableCell>Alert</TableCell>
                    <TableCell>Source → Destination</TableCell>
                    <TableCell>Protocol</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredAlerts.map((alert) => (
                    <TableRow key={alert.id}>
                      <TableCell>{formatTimestamp(alert.timestamp)}</TableCell>
                      <TableCell>
                        <Chip
                          label={alert.severity.toUpperCase()}
                          color={getSeverityColor(alert.severity)}
                          size="small"
                        />
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" sx={{ fontWeight: 'bold' }}>
                          {alert.signature}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {alert.message}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">
                          {alert.source_ip} → {alert.dest_ip}
                        </Typography>
                      </TableCell>
                      <TableCell>{alert.protocol}{alert.port ? `:${alert.port}` : ''}</TableCell>
                    </TableRow>
                  ))}
                  {filteredAlerts.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5}>
                        <Typography variant="body2" color="text.secondary" sx={{ py: 2, textAlign: 'center' }}>
                          {loading ? 'Loading alerts...' : 'No alerts match the selected severity.'}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Box>
        </TabPanel>

        <TabPanel value={tabValue} index={1}>
          <Box sx={{ p: 3 }}>
            <Grid container spacing={2} sx={{ mb: 3 }} alignItems="center">
              <Grid item xs={12} md={6}>
                <Typography variant="h6" gutterBottom>
                  Network Packet Analysis
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Sample packets from <code>GET /api/tools/wireshark</code>; filters apply to the loaded rows
                </Typography>
              </Grid>
              <Grid item xs={12} md={6}>
                <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                  <Button variant="outlined" startIcon={<Refresh />} onClick={loadTabData} disabled={loading}>
                    Refresh
                  </Button>
                  <Button
                    variant="outlined"
                    startIcon={<Download />}
                    onClick={() => exportData('Wireshark', filteredPackets)}
                  >
                    Export JSON
                  </Button>
                </Box>
              </Grid>
            </Grid>

            <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
              <Typography variant="subtitle2" gutterBottom>
                Packet Filters
              </Typography>
              <Grid container spacing={2}>
                <Grid item xs={12} md={4}>
                  <TextField
                    fullWidth
                    label="Source IP"
                    size="small"
                    value={filters.wireshark.src}
                    onChange={(event) => updateFilter('wireshark', { src: event.target.value })}
                  />
                </Grid>
                <Grid item xs={12} md={4}>
                  <TextField
                    fullWidth
                    label="Destination IP"
                    size="small"
                    value={filters.wireshark.dst}
                    onChange={(event) => updateFilter('wireshark', { dst: event.target.value })}
                  />
                </Grid>
                <Grid item xs={12} md={4}>
                  <FormControl fullWidth size="small">
                    <InputLabel id="wireshark-protocol-label">Protocol</InputLabel>
                    <Select
                      labelId="wireshark-protocol-label"
                      value={filters.wireshark.protocol}
                      label="Protocol"
                      onChange={(event) => updateFilter('wireshark', { protocol: event.target.value })}
                    >
                      <MenuItem value="all">All</MenuItem>
                      <MenuItem value="HTTP">HTTP</MenuItem>
                      <MenuItem value="TCP">TCP</MenuItem>
                      <MenuItem value="UDP">UDP</MenuItem>
                      <MenuItem value="SSH">SSH</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>
              </Grid>
            </Paper>

            <TableContainer component={Paper} variant="outlined">
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Time</TableCell>
                    <TableCell>Source</TableCell>
                    <TableCell>Destination</TableCell>
                    <TableCell>Protocol</TableCell>
                    <TableCell>Length</TableCell>
                    <TableCell>Info</TableCell>
                    <TableCell>Details</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredPackets.map((packet) => (
                    <TableRow key={packet.id} hover>
                      <TableCell>{packet.time}</TableCell>
                      <TableCell>{packet.src}</TableCell>
                      <TableCell>{packet.dst}</TableCell>
                      <TableCell>
                        <Chip label={packet.protocol} size="small" variant="outlined" />
                      </TableCell>
                      <TableCell>{packet.length}</TableCell>
                      <TableCell sx={{ maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {packet.info}
                      </TableCell>
                      <TableCell>
                        <Button
                          size="small"
                          startIcon={<Visibility />}
                          onClick={() => setSelectedPacket(packet)}
                        >
                          View
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                  {filteredPackets.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7}>
                        <Typography variant="body2" color="text.secondary" sx={{ py: 2, textAlign: 'center' }}>
                          {loading ? 'Loading packets...' : 'No packets match the current filters.'}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Box>
        </TabPanel>

        <TabPanel value={tabValue} index={2}>
          <Box sx={{ p: 3 }}>
            <Grid container spacing={2} sx={{ mb: 2 }} alignItems="center">
              <Grid item xs={12} md={6}>
                <Typography variant="h6" gutterBottom>
                  System Log Analysis
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Sample logs from <code>GET /api/tools/syslog</code>
                  {lastLoaded ? ` · loaded ${lastLoaded.toLocaleTimeString()}` : ''}
                </Typography>
              </Grid>
              <Grid item xs={12} md={6}>
                <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                  <TextField
                    size="small"
                    placeholder="Search logs..."
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start">
                          <Search />
                        </InputAdornment>
                      ),
                    }}
                    value={filters.syslog.search}
                    onChange={(event) => updateFilter('syslog', { search: event.target.value })}
                  />
                  <Button variant="outlined" startIcon={<Download />} onClick={() => exportData('Syslog', filteredLogs)}>
                    Export
                  </Button>
                </Box>
              </Grid>
            </Grid>

            <Grid container spacing={2} sx={{ mb: 2 }} alignItems="center">
              <Grid item xs={12} md={4}>
                <FormControl fullWidth size="small">
                  <InputLabel id="syslog-level-label">Log Level</InputLabel>
                  <Select
                    labelId="syslog-level-label"
                    value={filters.syslog.level}
                    label="Log Level"
                    onChange={(event) => updateFilter('syslog', { level: event.target.value })}
                  >
                    <MenuItem value="all">All Levels</MenuItem>
                    <MenuItem value="error">Error</MenuItem>
                    <MenuItem value="warn">Warning</MenuItem>
                    <MenuItem value="info">Info</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} md={4}>
                <FormControl fullWidth size="small">
                  <InputLabel id="syslog-source-label">Source</InputLabel>
                  <Select
                    labelId="syslog-source-label"
                    value={filters.syslog.source}
                    label="Source"
                    onChange={(event) => updateFilter('syslog', { source: event.target.value })}
                  >
                    <MenuItem value="all">All Sources</MenuItem>
                    {[...new Set(logs.map((log) => log.source))].filter(Boolean).map((source) => (
                      <MenuItem key={source} value={source}>{source}</MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} md={4}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, justifyContent: 'flex-end' }}>
                  <FormControlLabel
                    control={
                      <Switch
                        checked={autoRefresh}
                        onChange={(event) => setAutoRefresh(event.target.checked)}
                      />
                    }
                    label="Auto refresh (15s)"
                  />
                  <Button variant="outlined" startIcon={<Refresh />} onClick={loadTabData} disabled={loading}>
                    Refresh
                  </Button>
                </Box>
              </Grid>
            </Grid>

            <List sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'divider', borderRadius: 1 }}>
              {filteredLogs.map((log, index) => (
                <React.Fragment key={log.id}>
                  <ListItem alignItems="flex-start">
                    <ListItemIcon>
                      <Chip
                        label={log.level.toUpperCase()}
                        color={getLogLevelColor(log.level)}
                        size="small"
                      />
                    </ListItemIcon>
                    <ListItemText
                      primary={
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
                          <Typography variant="body2" component="span">
                            {log.timestamp} — {log.host} — {log.source}
                          </Typography>
                        </Box>
                      }
                      secondary={
                        <Typography variant="body2" sx={{ mt: 1, fontFamily: 'monospace', wordBreak: 'break-word' }}>
                          {log.message}
                        </Typography>
                      }
                    />
                  </ListItem>
                  {index < filteredLogs.length - 1 && <Divider />}
                </React.Fragment>
              ))}
              {filteredLogs.length === 0 && (
                <ListItem>
                  <ListItemText
                    primary={loading ? 'Loading logs...' : 'No logs match the current filters.'}
                  />
                </ListItem>
              )}
            </List>
          </Box>
        </TabPanel>
      </Card>

      <Dialog
        open={!!selectedPacket}
        onClose={() => setSelectedPacket(null)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>
          Packet Details {selectedPacket ? `— ${selectedPacket.protocol} ${selectedPacket.src} → ${selectedPacket.dst}` : ''}
        </DialogTitle>
        <DialogContent>
          {selectedPacket && (
            <Box>
              <Grid container spacing={2} sx={{ mb: 2 }}>
                <Grid item xs={6}>
                  <Typography variant="subtitle2">Time:</Typography>
                  <Typography variant="body2">{selectedPacket.time}</Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="subtitle2">Length:</Typography>
                  <Typography variant="body2">{selectedPacket.length} bytes</Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="subtitle2">Source:</Typography>
                  <Typography variant="body2">{selectedPacket.src}</Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="subtitle2">Destination:</Typography>
                  <Typography variant="body2">{selectedPacket.dst}</Typography>
                </Grid>
              </Grid>
              <Typography variant="subtitle2" gutterBottom>Payload:</Typography>
              <Paper sx={{ p: 2, bgcolor: 'grey.100' }}>
                <Typography variant="body2" sx={{ fontFamily: 'monospace', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                  {selectedPacket.payload || 'No payload data available'}
                </Typography>
              </Paper>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSelectedPacket(null)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default Tools;
