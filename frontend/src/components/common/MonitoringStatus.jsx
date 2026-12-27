import { useLanguage } from '../../context/useLanguage'

const statusCopy = {
  operational: {
    title: 'Live monitoring operational',
    message: 'All monitored sites have current readings from the configured provider.',
    className: 'monitoring-status-live',
  },
  degraded: {
    title: 'Some readings may be stale',
    message: 'Flood status is incomplete. Follow local authority guidance.',
    className: 'monitoring-status-warning',
  },
  simulation: {
    title: 'Narayani sample readings',
    message: 'Synthetic values for the demo site; they do not describe current river conditions.',
    className: 'monitoring-status-warning',
  },
  unavailable: {
    title: 'Current readings unavailable',
    message: 'No current flood status can be verified. This is not an all-clear.',
    className: 'monitoring-status-error',
  },
  not_configured: {
    title: 'Live monitoring is not configured',
    message: 'No alert result should be treated as an all-clear. Follow local authorities.',
    className: 'monitoring-status-error',
  },
}

const nepaliStatusCopy = {
  operational: {
    title: 'प्रत्यक्ष अनुगमन सञ्चालनमा छ',
    message: 'सबै अनुगमन गरिएका स्थानका ताजा मापन उपलब्ध छन्।',
    className: 'monitoring-status-live',
  },
  degraded: {
    title: 'केही मापन पुराना हुन सक्छन्',
    message: 'बाढीको अवस्था पूर्ण रूपमा पुष्टि भएको छैन। स्थानीय निकायको निर्देशन पालना गर्नुहोस्।',
    className: 'monitoring-status-warning',
  },
  simulation: {
    title: 'नारायणी नमूना मापन',
    message: 'प्रदर्शन स्थलका कृत्रिम मान हुन्; नदीको हालको अवस्था देखाउँदैनन्।',
    className: 'monitoring-status-warning',
  },
  unavailable: {
    title: 'ताजा मापन उपलब्ध छैन',
    message: 'हालको बाढी अवस्था पुष्टि गर्न सकिँदैन। यसलाई जोखिम नभएको संकेत नमान्नुहोस्; स्थानीय निकायको निर्देशन पालना गर्नुहोस्।',
    className: 'monitoring-status-error',
  },
  not_configured: {
    title: 'प्रत्यक्ष अनुगमन सेटअप गरिएको छैन',
    message: 'कुनै पनि चेतावनीलाई जोखिम नभएको संकेत नमान्नुहोस्। स्थानीय निकायको निर्देशन पालना गर्नुहोस्।',
    className: 'monitoring-status-error',
  },
}

const issueCopy = {
  invalid_data_mode: 'The configured flood data mode is invalid.',
  collection_disabled: 'Automatic reading collection is disabled.',
  provider_not_configured: 'A verified external flood-data provider is not configured.',
  no_monitored_locations: 'No monitored river sites are configured.',
  invalid_freshness_configuration: 'The reading freshness window is invalid.',
  no_current_readings: 'No recent readings are available.',
  stale_readings: 'One or more monitored sites have stale or missing readings.',
  synthetic_readings: 'Synthetic readings are present.',
}

const nepaliIssueCopy = {
  invalid_data_mode: 'बाढी तथ्याङ्क मोडको सेटिङ मान्य छैन।',
  collection_disabled: 'मापन सङ्कलन बन्द छ।',
  provider_not_configured: 'विश्वसनीय बाह्य बाढी-तथ्याङ्क स्रोत सेटअप गरिएको छैन।',
  no_monitored_locations: 'अनुगमन गरिने नदीस्थल सेटअप गरिएको छैन।',
  invalid_freshness_configuration: 'मापनको ताजापन जाँच गर्ने समय सीमा मान्य छैन।',
  no_current_readings: 'हालका मापन उपलब्ध छैनन्।',
  stale_readings: 'एक वा बढी स्थानका मापन पुराना वा उपलब्ध छैनन्।',
  synthetic_readings: 'कृत्रिम मापन समावेश छन्।',
}

export default function MonitoringStatus({ status, loading = false, error = '' }) {
  const { language } = useLanguage()
  if (loading) {
    return <div className="skeleton" style={{ height: 96 }} aria-label={language === 'ne' ? 'अनुगमनको अवस्था जाँच हुँदैछ' : 'Checking monitoring status'} />
  }

  const selectedCopy = language === 'ne' ? nepaliStatusCopy : statusCopy
  const selectedIssues = language === 'ne' ? nepaliIssueCopy : issueCopy
  const copy = selectedCopy[status?.status] || (language === 'ne'
    ? {
      title: 'प्रत्यक्ष अनुगमनको अवस्था पुष्टि गर्न सकिएन',
      message: 'कुनै चेतावनी नदेखिनुलाई जोखिम नभएको संकेत नमान्नुहोस्। स्थानीय निकायको निर्देशन पालना गर्नुहोस्।',
      className: 'monitoring-status-error',
    }
    : {
      title: 'Live monitoring status could not be verified',
      message: 'No alert result should be treated as an all-clear. Follow local authorities.',
      className: 'monitoring-status-error',
    })
  const isSimulation = status?.status === 'simulation'
  const reasons = isSimulation
    ? []
    : (status?.issues || []).map((issue) => selectedIssues[issue] || issue)

  return (
    <section className={`monitoring-status ${copy.className}`} role="status" aria-live="polite">
      <div>
        <strong>{copy.title}</strong>
        <p>{error || copy.message}</p>
        {reasons.length > 0 && <ul>{reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>}
        {status?.latestReadingAt && !isSimulation && (
          <small>{language === 'ne' ? 'अन्तिम मापन समय:' : 'Last reading recorded:'} {new Date(status.latestReadingAt).toLocaleString()}</small>
        )}
      </div>
    </section>
  )
}
