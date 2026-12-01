import { useEffect, useMemo, useRef, useState } from 'react';
import { Checkbox, InputField, NumberInput, ResultCard, SectionCard, SelectField } from '../components';
import quoteHarborBanner from '../assets/quote-harbor-banner.png';
import tffLogo from '../assets/tff-logo.png';
import { customsFees } from '../config/customsFees';
import { containerTypeOptions } from '../config/options';
import { normalizePort, shippingLines, useThcRates } from '../services/thc';
import {
  calculateJgtFcl,
  jgtCityOptions,
  jgtFixedSurcharges,
  jgtVisitSurcharges,
} from '../pricing/jgt';
import {
  generateLclQuotePdf,
  type LclQuoteDetails,
  type LclQuoteLanguage,
} from '../services/lclQuotePdfClient';
import {
  defaultFclSurcharges,
  fetchFclSurcharges,
  saveFclSurcharges,
  type FclSurcharges,
} from '../services/fclSurchargeService';
import { saveQuoteToSupabase, type QuoteStatus, type SavedQuote } from '../services/quoteService';
import type { ContainerType, FclTerminal, FclVisitSurcharge, FclWeightCategory } from '../types/fcl';
import type { ShipmentDirection } from '../types/shipment';
import { formatCurrency } from '../utils/formatCurrency';
import { formatNumber } from '../utils/formatNumber';
import { getDateInputValue, getQuoteValidityInfo } from '../utils/quoteValidity';

type FclPageProps = {
  direction: ShipmentDirection;
  newCalculationToken: number;
  openedQuote?: SavedQuote;
};

const carrierOptions = [{ label: 'JGT', value: 'jgt' }];

const terminalOptions: Array<{ label: string; value: FclTerminal }> = [
  { label: 'Euromax', value: 'euromax' },
  { label: 'Delta', value: 'delta' },
  { label: 'Botlek', value: 'botlek' },
];

const weightCategoryOptions: Array<{ label: string; value: FclWeightCategory }> = [
  { label: 'Onder 18 ton', value: 'under18t' },
  { label: '18 ton of meer', value: 'over18t' },
];

const incotermOptions = ['EXW', 'FCA', 'FOB', 'CFR', 'CIF', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP'].map(
  (incoterm) => ({ label: incoterm, value: incoterm }),
);

const visitSurchargeOptions: Array<{ label: string; value: FclVisitSurcharge }> = [
  { label: 'Geen', value: 'none' },
  { label: `RWG (${formatCurrency(jgtVisitSurcharges.rwg.surcharge)})`, value: 'rwg' },
  { label: `ECT/EMX/HPD2 (${formatCurrency(jgtVisitSurcharges.ectEmxHpd2.surcharge)})`, value: 'ectEmxHpd2' },
  { label: `Quay 1700/1718/1742/869/913 (${formatCurrency(jgtVisitSurcharges.quay.surcharge)})`, value: 'quay' },
];

const toNumber = (value: string) => Number(value) || 0;
const toText = (value: unknown) => (typeof value === 'string' ? value : '');
const toBoolean = (value: unknown) => (typeof value === 'boolean' ? value : false);

const createQuoteDetails = (direction: ShipmentDirection): LclQuoteDetails => ({
  customerName: '',
  customerReference: '',
  incoterms: direction === 'import' ? 'FOB' : 'CFR',
  loadingAddress: '',
  loadingPlace: direction === 'import' ? '' : 'Rotterdam',
  note: '',
  route: '',
  tffReference: '',
  unloadingAddress: '',
  unloadingPlace: direction === 'import' ? 'Rotterdam' : '',
  validity: '',
});

export function FclPage({ direction, newCalculationToken, openedQuote }: FclPageProps) {
  const [quoteDetails, setQuoteDetails] = useState<LclQuoteDetails>(() => createQuoteDetails(direction));
  const [city, setCity] = useState('');
  const [containerType, setContainerType] = useState<ContainerType>('20ft');
  const [weightCategory, setWeightCategory] = useState<FclWeightCategory>('under18t');
  const [terminal, setTerminal] = useState<FclTerminal>('euromax');
  const [pickupVisitSurcharge, setPickupVisitSurcharge] = useState<FclVisitSurcharge>('none');
  const [dropoffVisitSurcharge, setDropoffVisitSurcharge] = useState<FclVisitSurcharge>('none');
  const [centralSurcharges, setCentralSurcharges] = useState<FclSurcharges>(defaultFclSurcharges);
  const [dieselPercentage, setDieselPercentage] = useState(defaultFclSurcharges.dieselPercentage);
  const [oceanFreight, setOceanFreight] = useState('');
  const { rates: thcRates, error: thcError } = useThcRates();
  const [thcCarrier, setThcCarrier] = useState('');
  const [savedThc, setSavedThc] = useState<number>();
  const [extras, setExtras] = useState<Record<string,string>>({});
  const change = (key: string, value: string) => {
    if (key === 'included' || key === 'manualThc') setSavedThc(undefined);
    setExtras(prev => ({...prev, [key]:value}));
  };
  const n = (key: string) => Math.max(0, Number(extras[key]) || 0);
  const imp = direction === 'import';
  const qty = imp ? Number(extras.quantity ?? 1) : 1;
  const validQty = Number.isSafeInteger(qty) && qty >= 1;
  const port = normalizePort(quoteDetails.unloadingPlace);
  const matchingRates = thcRates.filter(row => row.carrier === thcCarrier && row.container_type === containerType);
  const automatic = (imp && port ? matchingRates.find(row => row.port === port) : undefined)
    ?? matchingRates.find(row => !row.port);
  const thcAmount = imp && extras.included === 'yes' ? 0 : imp && extras.manualThc ? n('manualThc') : savedThc ?? automatic?.amount;
  const missingThc = Boolean(thcCarrier && thcAmount === undefined);
  const [customsSelected, setCustomsSelected] = useState(false);
  const [gensetSelected, setGensetSelected] = useState(false);
  const [adrSelected, setAdrSelected] = useState(false);
  const [marginPercentage, setMarginPercentage] = useState('');
  const [quoteNumber, setQuoteNumber] = useState('');
  const [quoteStatus, setQuoteStatus] = useState<QuoteStatus>('Concept');
  const [savedQuoteId, setSavedQuoteId] = useState('');
  const [saveQuoteStatus, setSaveQuoteStatus] = useState('');
  const [saveQuoteError, setSaveQuoteError] = useState('');
  const [surchargeStatus, setSurchargeStatus] = useState('');
  const hasLoadedSurcharges = useRef(false);
  const shouldSaveSurcharges = useRef(false);
  const isImport = direction === 'import';
  const editedPorts = useRef({ loadingPlace: false, unloadingPlace: false });

  const updateDieselPercentage = (value: string) => {
    shouldSaveSurcharges.current = true;
    setCentralSurcharges({ dieselPercentage: value });
    setDieselPercentage(value);
  };

  useEffect(() => {
    setCustomsSelected(false);
  }, [direction]);

  useEffect(() => {
    if (containerType !== '20ft') {
      setWeightCategory('under18t');
    }
  }, [containerType]);

  useEffect(() => {
    if (openedQuote) {
      return;
    }

    const { incoterms, loadingPlace, unloadingPlace } = createQuoteDetails(direction);
    setQuoteDetails((currentDetails) => ({
      ...currentDetails,
      incoterms,
      loadingPlace: editedPorts.current.loadingPlace ? currentDetails.loadingPlace : loadingPlace,
      unloadingPlace: editedPorts.current.unloadingPlace ? currentDetails.unloadingPlace : unloadingPlace,
    }));
  }, [direction, openedQuote]);

  useEffect(() => {
    let isCurrent = true;

    fetchFclSurcharges()
      .then((surcharges) => {
        if (!isCurrent) {
          return;
        }

        setCentralSurcharges(surcharges);
        if (!openedQuote) {
          setDieselPercentage(surcharges.dieselPercentage);
        }
        hasLoadedSurcharges.current = true;
      })
      .catch((error) => {
        if (isCurrent) {
          hasLoadedSurcharges.current = true;
          setSurchargeStatus(error instanceof Error ? error.message : 'FCL toeslagen konden niet centraal worden geladen.');
        }
      });

    return () => {
      isCurrent = false;
    };
  }, [openedQuote]);

  useEffect(() => {
    if (!hasLoadedSurcharges.current || !shouldSaveSurcharges.current) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      saveFclSurcharges(centralSurcharges)
        .then(() => {
          shouldSaveSurcharges.current = false;
          setSurchargeStatus('FCL dieseltoeslag centraal opgeslagen.');
        })
        .catch((error) => {
          setSurchargeStatus(error instanceof Error ? error.message : 'FCL dieseltoeslag kon niet centraal worden opgeslagen.');
        });
    }, 700);

    return () => window.clearTimeout(timeoutId);
  }, [centralSurcharges]);

  useEffect(() => {
    if (!openedQuote || openedQuote.mode !== 'fcl') {
      return;
    }

    const formState = openedQuote.payload.formState ?? {};
    const restoredQuoteDetails = formState.quoteDetails ?? {};

    setSavedQuoteId(openedQuote.id);
    setQuoteNumber(openedQuote.quoteNumber);
    setQuoteStatus(openedQuote.status ?? 'Open');
    setQuoteDetails({
      customerName: toText(restoredQuoteDetails.customerName) || openedQuote.customerName,
      customerReference: toText(restoredQuoteDetails.customerReference) || openedQuote.customerReference,
      incoterms: toText(restoredQuoteDetails.incoterms) || openedQuote.incoterms,
      loadingAddress: toText(restoredQuoteDetails.loadingAddress),
      loadingPlace: toText(restoredQuoteDetails.loadingPlace) || openedQuote.loadingPlace,
      note: toText(restoredQuoteDetails.note),
      route: '',
      tffReference: toText(restoredQuoteDetails.tffReference) || openedQuote.tffReference,
      unloadingAddress: toText(restoredQuoteDetails.unloadingAddress),
      unloadingPlace: toText(restoredQuoteDetails.unloadingPlace) || openedQuote.unloadingPlace,
      validity: toText(restoredQuoteDetails.validity) || openedQuote.validity,
    });
    setExtras((formState.importDetails ?? {}) as Record<string,string>);
    setCity(toText(formState.city));
    setContainerType((containerTypeOptions.find(option => option.value === formState.containerType)?.value ?? '20ft') as ContainerType);
    setThcCarrier(toText(formState.thcCarrier));
    setSavedThc(typeof formState.thcAmount === 'number' ? formState.thcAmount : undefined);
    setWeightCategory(toText(formState.weightCategory) === 'over18t' ? 'over18t' : 'under18t');
    setTerminal(['euromax', 'delta', 'botlek'].includes(toText(formState.terminal)) ? toText(formState.terminal) as FclTerminal : 'euromax');
    setPickupVisitSurcharge(toText(formState.pickupVisitSurcharge) as FclVisitSurcharge || 'none');
    setDropoffVisitSurcharge(toText(formState.dropoffVisitSurcharge) as FclVisitSurcharge || 'none');
    setDieselPercentage(toText(formState.dieselPercentage) || centralSurcharges.dieselPercentage);
    setOceanFreight(toText(formState.oceanFreight));
    setCustomsSelected(toBoolean(formState.customsSelected));
    setGensetSelected(toBoolean(formState.gensetSelected));
    setAdrSelected(toBoolean(formState.adrSelected));
    setMarginPercentage(toText(formState.marginPercentage) || String(openedQuote.marginPercentage || ''));
    setSaveQuoteStatus(`Offerte ${openedQuote.quoteNumber} geopend.`);
    setSaveQuoteError('');
  }, [centralSurcharges.dieselPercentage, openedQuote]);

  useEffect(() => {
    if (newCalculationToken === 0 || openedQuote) {
      return;
    }

    setQuoteDetails(createQuoteDetails(direction));
    editedPorts.current = { loadingPlace: false, unloadingPlace: false };
    setExtras({});
    setCity('');
    setContainerType('20ft');
    setWeightCategory('under18t');
    setTerminal('euromax');
    setPickupVisitSurcharge('none');
    setDropoffVisitSurcharge('none');
    setDieselPercentage(centralSurcharges.dieselPercentage);
    setOceanFreight('');
    setThcCarrier('');
    setSavedThc(undefined);
    setCustomsSelected(false);
    setGensetSelected(false);
    setAdrSelected(false);
    setMarginPercentage('');
    setQuoteNumber('');
    setQuoteStatus('Concept');
    setSavedQuoteId('');
    setSaveQuoteStatus('Nieuwe calculatie gestart.');
    setSaveQuoteError('');
  }, [newCalculationToken, openedQuote]);

  const unit = useMemo(
    () =>
      calculateJgtFcl({
        adrCharge: jgtFixedSurcharges.defaultAdr,
        adrSelected,
        city,
        containerType,
        customsCharge: isImport ? customsFees.importClearance : customsFees.exportClearance,
        customsSelected,
        dieselPercentage: toNumber(dieselPercentage),
        gensetCharge: jgtFixedSurcharges.defaultGenset,
        gensetSelected,
        marginPercentage: toNumber(marginPercentage),
        oceanFreight: toNumber(oceanFreight),
        thcAmount: thcCarrier ? thcAmount : 0,
        terminal,
        dropoffVisitSurcharge,
        pickupVisitSurcharge,
        weightCategory,
      }),
    [
      adrSelected,
      city,
      containerType,
      customsSelected,
      dieselPercentage,
      gensetSelected,
      isImport,
      marginPercentage,
      oceanFreight,
      thcCarrier,
      thcAmount,
      terminal,
      dropoffVisitSurcharge,
      pickupVisitSurcharge,
      weightCategory,
    ],
  );

  const fx = isImport && extras.currency === 'USD' ? n('fx') : 1;
  const seaRows = [
    ['Zeevracht', unit.oceanFreight * fx * qty],
    ['THC', (thcAmount ?? 0) * qty],
    ['Overige zeevrachttoeslagen', n('seaExtra') * fx * qty],
  ] as const;
  const customsRows = [
    ['Inklaring', unit.customsCharge],
    ['Extra HS-codes', customsSelected ? Math.max(0, n('hs') - 1) * n('hsFee') : 0],
    ['Overige douanekosten', customsSelected ? n('customExtra') : 0],
  ] as const;
  const base = extras.base ? n('base') : unit.baseTransportRate;
  const diesel = extras.base ? (base + unit.terminalSurcharge) * Number(dieselPercentage) / 100 : unit.dieselCharge;
  const roadRows = [
    ['Kaal transporttarief', base * qty], ['Dieseltoeslag', diesel * qty],
    ['Terminaltoeslag', unit.terminalSurcharge * qty], ['Tol', unit.toll * qty],
    ['Bezoektoeslagen', unit.visitSurcharge * qty], ['Congestie', unit.congestionCharge * qty],
    ['Portbase', unit.portbaseCharge * qty], ['Genset', unit.gensetCharge * qty],
    ['ADR', unit.adrCharge * qty], ['Overige transportkosten', n('roadExtra') * qty],
  ] as const;
  const sum = (rows: ReadonlyArray<readonly [string,number]>) => rows.reduce((acc,row)=>acc+row[1],0);
  const seaTotal = sum(seaRows), customsTotal = sum(customsRows), roadTotal = sum(roadRows);
  const totalPurchase = seaTotal + customsTotal + roadTotal;
  const profit = totalPurchase * unit.marginPercentage / 100;
  const calculation = isImport ? {...unit, totalPurchase, profit, salesPrice: totalPurchase + profit} : unit;
  const hsCount = Number(extras.hs ?? '1');
  const validCustoms = !isImport || !customsSelected || (Number.isInteger(hsCount) && hsCount >= 1 && (hsCount === 1 || !!extras.hsFee));
  const hasRate = Boolean(calculation.rateRow || (isImport && extras.base)) && !missingThc && validQty && fx > 0 && validCustoms;
  const field = (key:string,label:string, props: {type?:string; fallback?:string; step?:string} = {}) => (
    <InputField label={label} name={key} type={props.type ?? 'number'} min="0" step={props.step ?? '0.01'}
      value={extras[key] ?? props.fallback ?? ''} onChange={e=>change(key,e.target.value)} />
  );
  const subtotal = (name:string,amount:number,valid=true) => <p className="import-subtotal">Totaal {name} <strong>{valid ? formatCurrency(amount) : 'Tarief ontbreekt'}</strong></p>;
  const importRows = [
    ['Zeevracht (incl. THC)',seaRows,seaTotal], ['Douane',customsRows,customsTotal], ['Transport',roadRows,roadTotal]
  ] as const;
  const sectionTotals = Object.fromEntries(importRows.map(([name,, amount], index) => {
    const complete = [!missingThc && fx > 0 && validQty, validCustoms, validQty && (!!unit.rateRow || !!extras.base)][index];
    return [name, complete ? formatCurrency(amount) : 'Onvolledig'];
  }));
  const visibleQuoteStatus =
    quoteStatus === 'Verlopen' && getQuoteValidityInfo(quoteDetails.validity, quoteStatus).daysUntilExpiry !== undefined
      ? getQuoteValidityInfo(quoteDetails.validity, quoteStatus).daysUntilExpiry! >= 0
        ? 'Open'
        : quoteStatus
      : quoteStatus;
  const quoteLoadingPlace = quoteDetails.loadingPlace || (isImport ? '' : 'Rotterdam');
  const quoteUnloadingPlace = quoteDetails.unloadingPlace;
  const resultRows = [
    { label: 'Richting', value: direction === 'import' ? 'Import' : 'Export' },
    { label: 'Plaatsnaam', value: calculation.city || '-' },
    { label: 'Werkelijke KM', value: calculation.km ? `${formatNumber(calculation.km, 0)} km` : '-' },
    {
      label: 'Tariefschijf',
      value: calculation.rateRow ? `t/m ${formatNumber(calculation.rateRow.maxKm, 0)} km` : '-',
    },
    { label: 'Containertype', value: containerType.toUpperCase() },
    ...(containerType === '20ft'
      ? [
          {
            label: 'Gewichtscategorie',
            value: weightCategory === 'under18t' ? 'Onder 18 ton' : '18 ton of meer',
          },
        ]
      : []),
    ...(calculation.ratedContainerType !== containerType
      ? [{ label: 'Tariefbasis', value: `${calculation.ratedContainerType}-tarief` }]
      : []),
    { label: 'Zeevracht', value: formatCurrency(calculation.oceanFreight) },
    ...(thcCarrier ? [{ label: 'THC ' + thcCarrier, value: thcAmount === undefined ? 'Niet ingesteld' : formatCurrency(thcAmount) }] : []),
    {
      label: 'Kaal transporttarief',
      value: hasRate ? formatCurrency(calculation.baseTransportRate) : '-',
    },
    {
      label: `${calculation.terminalLabel} km-toeslag`,
      value: formatCurrency(calculation.terminalSurcharge),
    },
    ...calculation.visitSurcharges.map((line) => ({
      label: line.label,
      value: formatCurrency(line.amount),
    })),
    ...(calculation.visitSurcharges.length > 1
      ? [{ label: 'Totaal bezoektoeslag', value: formatCurrency(calculation.visitSurcharge) }]
      : []),
    {
      label: `Dieseltoeslag ${formatNumber(toNumber(dieselPercentage))}%`,
      value: hasRate ? formatCurrency(calculation.dieselCharge) : '-',
    },
    { label: 'Tol', value: hasRate ? formatCurrency(calculation.toll) : '-' },
    { label: 'Congestietoeslag', value: formatCurrency(calculation.congestionCharge) },
    { label: 'Portbase toeslag', value: formatCurrency(calculation.portbaseCharge) },
    ...(customsSelected
      ? [{ label: isImport ? 'Inklaring' : 'Uitklaring', value: formatCurrency(calculation.customsCharge) }]
      : []),
    ...(gensetSelected ? [{ label: 'Genset toeslag', value: formatCurrency(calculation.gensetCharge) }] : []),
    ...(adrSelected ? [{ label: 'ADR toeslag', value: formatCurrency(calculation.adrCharge) }] : []),
    {
      label: 'Totaal inkoop',
      value: hasRate ? formatCurrency(calculation.totalPurchase) : '-',
      emphasis: true,
    },
  ];

  const updateQuoteDetails = <TKey extends keyof LclQuoteDetails>(
    key: TKey,
    value: LclQuoteDetails[TKey],
  ) => {
    if (key === 'loadingPlace') editedPorts.current.loadingPlace = true;
    if (key === 'unloadingPlace') editedPorts.current.unloadingPlace = true;
    setQuoteDetails((currentDetails) => ({ ...currentDetails, [key]: value }));
  };

  const validateQuoteInput = () => {
    if (!quoteDetails.customerName.trim() || !quoteDetails.incoterms.trim() || !quoteDetails.validity.trim()) {
      return 'Vul minimaal Klantnaam, Incoterms en Geldig t/m in.';
    }

    if (!validQty || fx <= 0) return 'Vul een positief geheel aantal containers en een geldige koers in.';
    if (isImport && customsSelected && n('hs') > 1 && !extras.hsFee) return 'Vul het tarief per extra HS-code in.';
    if (!validCustoms) return 'Vul een positief geheel aantal HS-codes in.';
    if (missingThc) return thcError || 'Stel eerst het THC-tarief voor deze rederij en dit containertype in.';
    if (!hasRate) {
      return 'De offerte kan nog niet worden verwerkt omdat er geen FCL-tarief is gevonden.';
    }

    return '';
  };

  const generateQuote = (language: LclQuoteLanguage) => {
    const validationError = validateQuoteInput();
    if (validationError) {
      window.alert(validationError);
      return;
    }

    generateLclQuotePdf({
      bannerUrl: quoteHarborBanner,
      details: {
        ...quoteDetails,
        loadingPlace: quoteLoadingPlace,
        unloadingPlace: quoteUnloadingPlace,
      },
      direction,
      language,
      loadMeters: `${containerType} ${weightCategory === 'over18t' ? '>= 18 ton' : '< 18 ton'}`,
      logoUrl: tffLogo,
      mode: 'fcl',
      palletLines: [],
      quoteNumber,
      salesPrice: formatCurrency(calculation.salesPrice),
      shipmentLines: [
        {
          dimensions: `${calculation.city || city || '-'} / ${calculation.km ? `${formatNumber(calculation.km, 0)} km` : '-'}`,
          quantity: String(qty),
          type: `${containerType}${calculation.ratedContainerType !== containerType ? ` (${calculation.ratedContainerType}-tarief)` : ''}`,
          weightPerItem: weightCategory === 'over18t' ? '18 ton of meer' : 'Onder 18 ton',
        },
      ],
    });
  };

  const saveQuote = async () => {
    setSaveQuoteStatus('');
    setSaveQuoteError('');

    const validationError = validateQuoteInput();
    if (validationError) {
      setSaveQuoteError(validationError);
      return;
    }

    try {
      const savedQuote = await saveQuoteToSupabase({
        customerName: quoteDetails.customerName,
        customerReference: quoteDetails.customerReference,
        direction,
        existingQuoteId: savedQuoteId || undefined,
        incoterms: quoteDetails.incoterms,
        loadingPlace: quoteLoadingPlace,
        marginPercentage: calculation.marginPercentage,
        mode: 'fcl',
        payload: {
          costs: {
            ...(isImport ? {seaTotal, customsTotal, roadTotal, breakdown: importRows} : {}),
            baseTransportRate: calculation.baseTransportRate,
            congestionCharge: calculation.congestionCharge,
            customsCharge: calculation.customsCharge,
            dieselCharge: calculation.dieselCharge,
            km: calculation.km,
            oceanFreight: calculation.oceanFreight,
            thcAmount: thcCarrier ? thcAmount : 0,
            portbaseCharge: calculation.portbaseCharge,
            profit: calculation.profit,
            salesPrice: calculation.salesPrice,
            terminalSurcharge: calculation.terminalSurcharge,
            toll: calculation.toll,
            totalPurchase: calculation.totalPurchase,
            visitSurcharge: calculation.visitSurcharge,
          },
          formState: {
            ...(isImport ? {importDetails: extras} : {}),
            adrSelected,
            city,
            containerType,
            customsSelected,
            dieselPercentage,
            dropoffVisitSurcharge,
            gensetSelected,
            marginPercentage,
            oceanFreight,
            thcCarrier,
            thcAmount: thcCarrier ? thcAmount : undefined,
            pickupVisitSurcharge,
            quoteDetails: {
              ...quoteDetails,
              loadingPlace: quoteLoadingPlace,
              unloadingPlace: quoteUnloadingPlace,
            },
            terminal,
            weightCategory,
          },
          quoteDetails: {
            ...quoteDetails,
            loadingPlace: quoteLoadingPlace,
            unloadingPlace: quoteUnloadingPlace,
          },
        },
        purchasePrice: calculation.totalPurchase,
        salesPrice: calculation.salesPrice,
        status: visibleQuoteStatus,
        tffReference: quoteDetails.tffReference,
        unloadingPlace: quoteUnloadingPlace,
        validUntil: getDateInputValue(quoteDetails.validity),
        validity: quoteDetails.validity,
      });

      setSavedQuoteId(savedQuote.id);
      setQuoteNumber(savedQuote.quoteNumber);
      setSaveQuoteStatus(
        savedQuoteId
          ? `Offerte bijgewerkt: ${savedQuote.quoteNumber}.`
          : `Offerte opgeslagen: ${savedQuote.quoteNumber}.`,
      );
    } catch (error) {
      setSaveQuoteError(error instanceof Error ? error.message : 'Offerte kon niet worden opgeslagen.');
    }
  };

  return (
    <div className={isImport ? "page-grid import-calculator" : "page-grid"}>
      <div className="lcl-content">
        <SectionCard title={isImport ? "① Zending · Basisgegevens" : "Offertegegevens"}>
          <form className="form-grid quote-form">
          <InputField
            label="Klantnaam *"
            name="customerName"
            onChange={(event) => updateQuoteDetails('customerName', event.target.value)}
            type="text"
            value={quoteDetails.customerName}
          />
          <InputField
            label="TFF referentie"
            name="tffReference"
            onChange={(event) => updateQuoteDetails('tffReference', event.target.value)}
            type="text"
            value={quoteDetails.tffReference}
          />
          <InputField
            label="Klantreferentie"
            name="customerReference"
            onChange={(event) => updateQuoteDetails('customerReference', event.target.value)}
            type="text"
            value={quoteDetails.customerReference}
          />
          <SelectField
            label="Incoterms *"
            name="incoterms"
            onChange={(event) => updateQuoteDetails('incoterms', event.target.value)}
            options={[{ label: 'Kies incoterm', value: '' }, ...incotermOptions]}
            value={quoteDetails.incoterms}
          />
          <InputField
            label="Laadhaven"
            name="loadingPlace"
            onChange={(event) => updateQuoteDetails('loadingPlace', event.target.value)}
            placeholder={isImport ? undefined : "Rotterdam"}
            type="text"
            value={quoteDetails.loadingPlace}
          />
          <InputField
            label="Loshaven"
            name="unloadingPlace"
            onChange={(event) => {updateQuoteDetails('unloadingPlace', event.target.value); setSavedThc(undefined);}}
            placeholder={isImport ? 'Bijv. Rotterdam' : undefined}
            type="text"
            value={quoteDetails.unloadingPlace}
          />
          <InputField
            label="Geldig t/m *"
            name="validity"
            onChange={(event) => updateQuoteDetails('validity', event.target.value)}
            type="date"
            value={quoteDetails.validity}
          />
          <label className="field quote-note" htmlFor="fcl-quote-note">
            <span>Opmerking / omschrijving</span>
            <textarea
              id="fcl-quote-note"
              name="quoteNote"
              onChange={(event) => updateQuoteDetails('note', event.target.value)}
              rows={3}
              value={quoteDetails.note}
            />
          </label>
          {isImport && <>
          {field('quantity','Aantal containers',{fallback:'1',step:'1'})}
          <SelectField
            label="Containertype"
            name="containerType"
            onChange={(event) => { setContainerType(event.target.value as ContainerType); setSavedThc(undefined); }}
            options={containerTypeOptions}
            value={containerType}
          />
          {containerType === '20ft' ? (
            <SelectField
              label="Gewicht"
              name="weightCategory"
              onChange={(event) => setWeightCategory(event.target.value as FclWeightCategory)}
              options={weightCategoryOptions}
              value={weightCategory}
            />
          ) : null}

          {field('number','Containernummer (optioneel)',{type:'text'})}
          <NumberInput label="Brutogewicht per container (kg)" value={extras.gross ?? ''} onChange={e=>{change('gross',e.target.value); setWeightCategory(Number(e.target.value)>=18000 ? 'over18t':'under18t');}} />
            <Checkbox
              checked={adrSelected}
              label={`ADR (${formatCurrency(jgtFixedSurcharges.defaultAdr)})`}
              name="adr"
              onChange={(event) => setAdrSelected(event.target.checked)}
            />

          </>}
          </form>
        </SectionCard>
        {isImport && <>
          <SectionCard title="② Zeevracht"><div className="form-grid">
          <SelectField label="THC-rederij" name="thcCarrier" value={thcCarrier}
            options={[{ value: '', label: 'Geen THC' }, ...shippingLines]}
            onChange={event => { setThcCarrier(event.target.value); setSavedThc(undefined); }} />
          <NumberInput
            label="Zeevracht per container"
            name="oceanFreight"
            onChange={(event) => setOceanFreight(event.target.value)}
            placeholder="0,00"
            value={oceanFreight}
          />


          <SelectField label="Valuta zeevracht" value={extras.currency ?? 'EUR'} options={['EUR','USD'].map(value=>({value,label:value}))} onChange={e=>change('currency',e.target.value)} />
          {extras.currency==='USD' && field('fx','EUR per USD')}
          {field('seaExtra','Overige zeevrachttoeslagen per container')}
          <Checkbox name="included" label="THC inbegrepen" checked={extras.included==='yes'} onChange={e=>change('included',e.target.checked?'yes':'')} />
          {extras.included!=='yes' && field('manualThc','Handmatige THC per container (EUR)')}
            <output>THC per container: {thcAmount!==undefined ? formatCurrency(thcAmount) : thcCarrier ? thcError || 'Geen ingesteld tarief' : 'Geen THC'}</output>
          </div>{subtotal('zeevracht',seaTotal,!missingThc && validQty && fx>0)}</SectionCard>
          <SectionCard title="③ Douane · Inklaring"><div className="form-grid">
            <Checkbox
              checked={customsSelected}
              label={`${isImport ? 'Inklaring' : 'Uitklaring'} (${formatCurrency(
                isImport ? customsFees.importClearance : customsFees.exportClearance,
              )})`}
              name={isImport ? 'customsImport' : 'customsExport'}
              onChange={(event) => setCustomsSelected(event.target.checked)}
            />

          {customsSelected && <>{field('hs','Aantal HS-codes',{fallback:'1',step:'1'})}
          {n('hs')>1 && field('hsFee','EUR per extra HS-code')}{field('customExtra','Overige douanekosten (EUR)')}</>}
          </div>{subtotal('douane',customsTotal,validCustoms)}</SectionCard>
        </>}
        <SectionCard
          title={isImport ? "④ Transport · Natransport" : "FCL zending"}
          description="JGT transporttarief op basis van plaats, kilometers en containertype."
        >
          <form className="form-grid">
          <SelectField label="Vervoerder" name="carrier" options={carrierOptions} value="jgt" disabled />
          <InputField
            label="Plaatsnaam"
            list="jgt-city-options"
            name="city"
            onChange={(event) => setCity(event.target.value)}
            placeholder="Bijv. Joure"
            type="text"
            value={city}
          />
          {!isImport && <>
          <SelectField
            label="Containertype"
            name="containerType"
            onChange={(event) => { setContainerType(event.target.value as ContainerType); setSavedThc(undefined); }}
            options={containerTypeOptions}
            value={containerType}
          />
          <SelectField label="THC-rederij" name="thcCarrier" value={thcCarrier}
            options={[{ value: '', label: 'Geen THC' }, ...shippingLines]}
            onChange={event => { setThcCarrier(event.target.value); setSavedThc(undefined); }} />
          {thcCarrier && <label className="field"><span>THC per container</span>
            <output>{thcAmount === undefined ? thcError || 'Tarief instellen bij Instellingen' : formatCurrency(thcAmount)}</output>
          </label>}
          {containerType === '20ft' ? (
            <SelectField
              label="Gewicht"
              name="weightCategory"
              onChange={(event) => setWeightCategory(event.target.value as FclWeightCategory)}
              options={weightCategoryOptions}
              value={weightCategory}
            />
          ) : null}
          </>}
          <SelectField
            label="Terminal/toeslagkeuze"
            name="terminal"
            onChange={(event) => setTerminal(event.target.value as FclTerminal)}
            options={terminalOptions}
            value={terminal}
          />
          <div className="visit-surcharge-card">
            <div className="visit-surcharge-heading">
              <span>Bezoektoeslagen</span>
            </div>
            <SelectField
              label="Uithalen"
              name="pickupVisitSurcharge"
              onChange={(event) => setPickupVisitSurcharge(event.target.value as FclVisitSurcharge)}
              options={visitSurchargeOptions}
              value={pickupVisitSurcharge}
            />
            <SelectField
              label="Leeg inleveren"
              name="dropoffVisitSurcharge"
              onChange={(event) => setDropoffVisitSurcharge(event.target.value as FclVisitSurcharge)}
              options={visitSurchargeOptions}
              value={dropoffVisitSurcharge}
            />
          </div>
          <NumberInput
            label="Dieseltoeslag (%)"
            name="dieselPercentage"
            onChange={(event) => updateDieselPercentage(event.target.value)}
            placeholder="0"
            value={dieselPercentage}
          />
          {!isImport && <>
          <NumberInput
            label="Zeevracht (€)"
            name="oceanFreight"
            onChange={(event) => setOceanFreight(event.target.value)}
            placeholder="0,00"
            value={oceanFreight}
          />

          </>}
          <div className="checkbox-group" aria-label="FCL opties">
          {!isImport && <>
            <Checkbox
              checked={customsSelected}
              label={`${isImport ? 'Inklaring' : 'Uitklaring'} (${formatCurrency(
                isImport ? customsFees.importClearance : customsFees.exportClearance,
              )})`}
              name={isImport ? 'customsImport' : 'customsExport'}
              onChange={(event) => setCustomsSelected(event.target.checked)}
            />
          </>}
            <Checkbox
              checked={gensetSelected}
              label={`Genset (${formatCurrency(jgtFixedSurcharges.defaultGenset)})`}
              name="genset"
              onChange={(event) => setGensetSelected(event.target.checked)}
            />
          {!isImport && <>
            <Checkbox
              checked={adrSelected}
              label={`ADR (${formatCurrency(jgtFixedSurcharges.defaultAdr)})`}
              name="adr"
              onChange={(event) => setAdrSelected(event.target.checked)}
            />
          </>}
          </div>
          {isImport && <>{field('postcode','Postcode',{type:'text'})}
          <output>Afstand: {unit.km ?? '–'} km · Tariefschijf: {unit.rateRow?.maxKm ?? '–'} km · Kaal tarief: {unit.rateRow ? formatCurrency(unit.baseTransportRate) : '–'}</output>
          {field('base','Afwijkend kaal tarief per container (EUR)')}{field('roadExtra','Overige kosten per container (EUR)')}</>}
          </form>
          {isImport && subtotal('transport',roadTotal,!!unit.rateRow || !!extras.base)}

          <datalist id="jgt-city-options">
            {jgtCityOptions.map((option) => (
              <option key={option} value={option} />
            ))}
          </datalist>

          {calculation.errors.length > 0 ? (
            <div className="notice-list" role="alert">
              {calculation.errors.map((error) => (
                <p key={error}>{error}</p>
              ))}
            </div>
          ) : null}
          {surchargeStatus ? <p className="settings-status compact-status">{surchargeStatus}</p> : null}

        </SectionCard>
      </div>

      <ResultCard
        actions={
          <>
            <button className="pdf-action secondary" onClick={() => void saveQuote()} type="button">
              Offerte opslaan
            </button>
            <button className="pdf-action" onClick={() => generateQuote('nl')} type="button">
              Offerte PDF genereren
            </button>
            <button className="pdf-action secondary" onClick={() => generateQuote('en')} type="button">
              Quote PDF in English
            </button>
            {saveQuoteStatus ? <p className="settings-status quote-save-message">{saveQuoteStatus}</p> : null}
            {saveQuoteError ? <p className="settings-error quote-save-message">{saveQuoteError}</p> : null}
          </>
        }
        quoteNumber={quoteNumber}
        sectionTotals={isImport ? sectionTotals : undefined}
        rows={isImport ? importRows.flatMap(([section,rows])=>[...rows.map(([label,amount])=>({section,label,value:label==='THC' && missingThc ? 'Tarief ontbreekt' : formatCurrency(amount)})),{section,label:'Subtotaal',value:sectionTotals[section]}]) : resultRows}
        salesPrice={hasRate ? formatCurrency(calculation.salesPrice) : '-'}
        title={isImport ? "⑤ Resultaat en offerte" : "FCL overzicht"}
        totalPurchase={hasRate ? formatCurrency(calculation.totalPurchase) : '-'}
      >
        <section className="sales-card">
          <h3>VERKOOP</h3>
          <NumberInput
            label="Marge (%)"
            name="marginPercentage"
            onChange={(event) => setMarginPercentage(event.target.value)}
            placeholder="0"
            value={marginPercentage}
          />
          <div className="summary-list sales-summary">
            <div className="summary-row">
              <span>Inkoopprijs</span>
              <strong>{hasRate ? formatCurrency(calculation.totalPurchase) : '-'}</strong>
            </div>
            <div className="summary-row">
              <span>Winst</span>
              <strong>{hasRate ? formatCurrency(calculation.profit) : '-'}</strong>
            </div>
            <div className="summary-row total">
              <span>Verkoopprijs</span>
              <strong>{hasRate ? formatCurrency(calculation.salesPrice) : '-'}</strong>
            </div>
          </div>
        </section>
      </ResultCard>
    </div>
  );
}
