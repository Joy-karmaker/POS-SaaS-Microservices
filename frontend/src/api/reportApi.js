import apiClient from './apiClient'

export async function getReportSummary() {
  const { data } = await apiClient.get('/reports/summary')
  return data
}

export async function getDailySales(date) {
  const { data } = await apiClient.get('/reports/daily-sales', {
    params: date ? { date } : {},
  })
  return data
}
