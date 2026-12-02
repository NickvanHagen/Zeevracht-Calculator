import { CommercialSummary } from '../components/CommercialSummary';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Checkbox, InputField, NumberInput, ResultCard, SectionCard, SelectField } from '../components';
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
  downloadLclQuotePdf,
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
import { toSurchargeInputValue } from '../utils/toSurchargeInputValue';
import { formatNumber } from '../utils/formatNumber';
import { getDateInputValue, getQuoteValidityInfo } from '../utils/quoteValidity';

type FclPageProps = {
  employee?: string;
  direction: ShipmentDirection;
  newCalculationToken: number;
  openedQuote?: SavedQuote;
};

const carrierOptions = [{ label: 'JGT', value: 'jgt' }];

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

export function FclPage({ employee, direction, newCalculationToken, openedQuote }: FclPageProps) {
  const [quoteDetails, setQuoteDetails] = useState<LclQuoteDetails>(() => createQuoteDetails(direction));
  const [city, setCity] = useState('');
  const [containerType, setContainerType] = useState<ContainerType>('20ft');
  const [weightCategory, setWeightCategory] = useState<FclWeightCategory>('under18t');
  const [terminal, setTerminal] = useState<FclTerminal>('euromax');
  const [pickupVisitSurcharge, setPickupVisitSurcharge] = useState<FclVisitSurcharge>('none');
  const [dropoffVisitSurcharge, setDropoffVisitSurcharge] = useState<FclVisitSurcharge>('none');
  const [centralSurcharges, setCentralSurcharges] = useState<FclSurcharges>(defaultFclSurcharges);
  const [dieselInput, setDieselInput] = useState<string>();
  const dieselPercentage = toSurchargeInputValue(dieselInput) ?? centralSurcharges.dieselPercentage;
  const [oceanFreight, setOceanFreight] = useState('');
  const isImport = direction === 'import';
  const { rates: thcRates, error: thcError } = useThcRates(isImport);
  const [thcCarrier, setThcCarrier] = useState('');
  const [savedThc, setSavedThc] = useState<number>();
  const [extras, setExtras] = useState<Record<string,string>>({});
  const n = (key: string) => isImport ? Math.max(0, Number(extras[key]) || 0) : 0;
  const qty = isImport ? Number(extras.quantity ?? 1) : 1;
  const validQty = Number.isSafeInteger(qty) && qty >= 1;
  const port = normalizePort(quoteDetails.unloadingPlace);
  const matchingRates = thcRates.filter(row => row.carrier === thcCarrier && row.container_type === containerType);
  const automatic = (port ? matchingRates.find(row => row.port === port) : undefined)
    ?? matchingRates.find(row => !row.port);
  const thcAmount = isImport
    ? extras.included === 'yes' ? 0 : extras.manualThc ? n('manualThc') : savedThc ?? automatic?.amount
    : undefined;
  const missingThc = isImport && Boolean(thcCarrier) && thcAmount === undefined;
  const [customsSelected, setCustomsSelected] = useState(true);
  const [gensetSelected, setGensetSelected] = useState(false);
  const [adrSelected, setAdrSelected] = useState(false);
  const [manualSales, setManualSales] = useState<string>();
  const [marginPercentage, setMarginPercentage] = useState('');
  const [quoteNumber, setQuoteNumber] = useState('');
  const [quoteStatus, setQuoteStatus] = useState<QuoteStatus>('Concept');
  const [savedQuoteId, setSavedQuoteId] = useState('');
  const [saveQuoteStatus, setSaveQuoteStatus] = useState('');
  const [saveQuoteError, setSaveQuoteError] = useState('');
  const [surchargeStatus, setSurchargeStatus] = useState('');
  const [hasLoadedSurcharges, setHasLoadedSurcharges] = useState(false);
  const shouldSaveSurcharges = useRef(false);
  const surchargeSaveQueue = useRef(Promise.resolve());
  const editedPorts = useRef({ loadingPlace: false, unloadingPlace: false });

  const updateDieselPercentage = (value: string) => {
    setDieselInput(value);
    const percentage = toSurchargeInputValue(value);
    if (percentage === undefined) return;
    shouldSaveSurcharges.current = true;
    setSurchargeStatus('');
    setCentralSurcharges({ dieselPercentage: percentage });
  };

  useEffect(() => {
    setCustomsSelected(true);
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
        setHasLoadedSurcharges(true);
      })
      .catch((error) => {
        if (isCurrent) {
          setHasLoadedSurcharges(true);
          setSurchargeStatus(error instanceof Error ? error.message : 'FCL toeslagen konden niet centraal worden geladen.');
        }
      });

    return () => {
      isCurrent = false;
    };
  }, []);

  useEffect(() => {
    if (!hasLoadedSurcharges || !shouldSaveSurcharges.current) {
      return;
    }

    let isCurrent = true;
    const timeoutId = window.setTimeout(() => {
      shouldSaveSurcharges.current = false;
      surchargeSaveQueue.current = surchargeSaveQueue.current
        .then(() => saveFclSurcharges(centralSurcharges))
        .then(() => {
          if (isCurrent) setSurchargeStatus('FCL dieseltoeslag centraal opgeslagen.');
        })
        .catch((error) => {
          if (isCurrent) setSurchargeStatus(error instanceof Error ? error.message : 'FCL dieseltoeslag kon niet centraal worden opgeslagen.');
        });
    }, 700);

    return () => {
      isCurrent = false;
      window.clearTimeout(timeoutId);
    };
  }, [centralSurcharges, hasLoadedSurcharges]);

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
      customerDescription: toText(restoredQuoteDetails.customerDescription),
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
    setThcCarrier(openedQuote.direction === 'import' ? toText(formState.thcCarrier) : '');
    setSavedThc(openedQuote.direction === 'import' && typeof formState.thcAmount === 'number' ? formState.thcAmount : undefined);
    setWeightCategory(toText(formState.weightCategory) === 'over18t' ? 'over18t' : 'under18t');
    setTerminal(['euromax', 'delta', 'botlek'].includes(toText(formState.terminal)) ? toText(formState.terminal) as FclTerminal : 'euromax');
    setPickupVisitSurcharge(toText(formState.pickupVisitSurcharge) as FclVisitSurcharge || 'none');
    setDropoffVisitSurcharge(toText(formState.dropoffVisitSurcharge) as FclVisitSurcharge || 'none');
    setDieselInput(toSurchargeInputValue(formState.dieselPercentage));
    setOceanFreight(toText(formState.oceanFreight));
    setCustomsSelected(toBoolean(formState.customsSelected));
    setGensetSelected(toBoolean(formState.gensetSelected));
    setAdrSelected(toBoolean(formState.adrSelected));
    setManualSales(formState.pricingInputMode === 'sales' ? String(openedQuote.salesPrice) : undefined);
    setMarginPercentage(toText(formState.marginPercentage) || String(openedQuote.marginPercentage || ''));
    setSaveQuoteStatus(`Offerte ${openedQuote.quoteNumber} geopend.`);
    setSaveQuoteError('');
  }, [openedQuote]);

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
    setDieselInput(undefined);
    setOceanFreight('');
    setThcCarrier('');
    setSavedThc(undefined);
    setCustomsSelected(true);
    setGensetSelected(false);
    setAdrSelected(false);
    setManualSales(undefined);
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
        thcAmount: isImport && thcCarrier ? thcAmount : 0,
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
    ...(isImport ? [['THC', (thcAmount ?? 0) * qty] as const] : []),
    ['Overige zeevrachttoeslagen', n('seaExtra') * fx * qty],
  ] as const;
  const customsRows = [
    [isImport ? 'Inklaring' : 'Uitklaring', unit.customsCharge],
    ['Extra HS-codes', customsSelected ? Math.max(0, n('hs') - 1) * n('hsFee') : 0],
    ['Overige douanekosten', customsSelected ? n('customExtra') : 0],
  ] as const;
  const base = isImport && extras.base ? n('base') : unit.baseTransportRate;
  const diesel = isImport && extras.base ? (base + unit.terminalSurcharge) * Number(dieselPercentage) / 100 : unit.dieselCharge;
  const roadRows = [
    ['Kaal transporttarief', base * qty], ['Dieseltoeslag', diesel * qty],
    ['Terminaltoeslag', unit.terminalSurcharge * qty], ['Tol', unit.toll * qty],
    ['Bezoektoeslagen', unit.visitSurcharge * qty], ['Congestie', unit.congestionCharge * qty],
    ['Portbase', unit.portbaseCharge * qty], ['Genset', unit.gensetCharge * qty],
    ['ADR', unit.adrCharge * qty], ['Overige transportkosten', n('roadExtra') * qty],
  ] as const;
  const sum = (rows: ReadonlyArray<readonly [string,number]>) => rows.reduce((acc,row)=>acc+row[1],0);
  const seaTotal = sum(seaRows), customsTotal = sum(customsRows), roadTotal = sum(roadRows);
  const totalPurchase = isImport ? seaTotal + customsTotal + roadTotal : unit.totalPurchase;
  const hasManualSales = manualSales !== undefined && manualSales !== '';
  const salesPrice = hasManualSales ? Math.max(0, toNumber(manualSales)) : totalPurchase * (1 + unit.marginPercentage / 100);
  const profit = salesPrice - totalPurchase;
  const effectiveMargin = hasManualSales && totalPurchase > 0 ? profit / totalPurchase * 100 : unit.marginPercentage;
  const calculation = {...unit, totalPurchase, profit, salesPrice, marginPercentage: effectiveMargin};
  const hsCount = Number(extras.hs ?? '1');
  const validCustoms = !isImport || !customsSelected || (Number.isInteger(hsCount) && hsCount >= 1 && (hsCount === 1 || !!extras.hsFee));
  const hasRate = Boolean(calculation.rateRow || (isImport && extras.base)) && !missingThc && validQty && fx > 0 && validCustoms;
  const costRows = [
    [isImport ? 'Zeevracht (incl. THC)' : 'Zeevracht',seaRows,seaTotal], ['Douane',customsRows,customsTotal], ['Transport',roadRows,roadTotal]
  ] as const;

  const visibleQuoteStatus =
    quoteStatus === 'Verlopen' && getQuoteValidityInfo(quoteDetails.validity, quoteStatus).daysUntilExpiry !== undefined
      ? getQuoteValidityInfo(quoteDetails.validity, quoteStatus).daysUntilExpiry! >= 0
        ? 'Open'
        : quoteStatus
      : quoteStatus;
  const quoteLoadingPlace = quoteDetails.loadingPlace || (isImport ? '' : 'Rotterdam');
  const quoteUnloadingPlace = quoteDetails.unloadingPlace;
  const shipmentRows = [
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

  const pdfServices = {freight: unit.oceanFreight > 0, thc: (thcAmount ?? 0)>0 || (isImport && extras.included==='yes'), customs:customsSelected, road:hasRate, dg:adrSelected};
  const downloadQuote = (language: LclQuoteLanguage, quoteNumber: string) => {
    return downloadLclQuotePdf({
      employee,
      services: pdfServices,

      details: {
        ...quoteDetails,
        loadingPlace: quoteLoadingPlace,
        unloadingPlace: quoteUnloadingPlace,
        loadingAddress: quoteDetails.loadingAddress || (isImport ? "" : city),
        unloadingAddress: quoteDetails.unloadingAddress || (isImport ? city : ""),
      },
      direction,
      language,
      loadMeters: `${containerType} ${weightCategory === 'over18t' ? '>= 18 ton' : '< 18 ton'}`,
      logoUrl: tffLogo,
      mode: 'fcl',
      palletLines: [],
      quoteNumber,
      salesPrice: calculation.salesPrice.toLocaleString(language==='en'?'en-GB':'nl-NL',{style:'currency',currency:'EUR',currencyDisplay:'code'}),
      shipmentLines: [
        {
          dimensions: `${calculation.city || city || '-'} / ${calculation.km ? `${formatNumber(calculation.km, 0)} km` : '-'}`,
          quantity: String(qty),
          type: containerType,
          weightPerItem: isImport && extras.gross ? Number(extras.gross).toLocaleString(language==='nl'?'nl-NL':'en-GB')+' kg' : weightCategory === 'over18t' ? '18 ton of meer' : 'Onder 18 ton',
        },
      ],
    });
  };

  const [savingQuote, setSavingQuote] = useState(false);
  const saveQuote = async (language?: LclQuoteLanguage) => {
    if (savingQuote) return;
    setSaveQuoteStatus('');
    setSaveQuoteError('');

    const validationError = validateQuoteInput();
    if (validationError) {
      setSaveQuoteError(validationError);
      return;
    }

    setSavingQuote(true);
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
          pdfServices,
          costs: {
            ...(isImport ? {seaTotal, customsTotal, roadTotal, breakdown: costRows} : {}),
            baseTransportRate: calculation.baseTransportRate,
            congestionCharge: calculation.congestionCharge,
            customsCharge: calculation.customsCharge,
            dieselCharge: calculation.dieselCharge,
            km: calculation.km,
            oceanFreight: calculation.oceanFreight,
            thcAmount: isImport && thcCarrier ? thcAmount : 0,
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
            marginPercentage: hasManualSales ? String(effectiveMargin) : marginPercentage,
            pricingInputMode: hasManualSales ? 'sales' : 'margin',
            oceanFreight,
            ...(isImport ? { thcCarrier, thcAmount: thcCarrier ? thcAmount : undefined } : {}),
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
      if (language) await downloadQuote(language, savedQuote.quoteNumber);
    } catch (error) {
      setSaveQuoteError(error instanceof Error ? error.message : 'Offerte kon niet worden opgeslagen.');
    } finally {
      setSavingQuote(false);
    }
  };

  return (
    <div className="page-grid">
      <div className="lcl-content">
        <SectionCard title="Offertegegevens">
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
          {quoteDetails.incoterms === 'EXW' && (
            <InputField
              label="Laadadres (EXW)"
              name="loadingAddress"
              onChange={(event) => updateQuoteDetails('loadingAddress', event.target.value)}
              placeholder="Straat, postcode, plaats en land"
              value={quoteDetails.loadingAddress}
            />
          )}
          <div className="quote-notes">
            <label className="field">
              <span>Omschrijving op klantofferte</span>
              <textarea
                name="customerDescription"
                rows={3}
                onChange={(event) => updateQuoteDetails('customerDescription', event.target.value)}
                value={quoteDetails.customerDescription ?? ''}
              />
            </label>
            <label className="field">
              <span>Opmerking / omschrijving (intern)</span>
              <textarea
                name="quoteNote"
                rows={3}
                onChange={(event) => updateQuoteDetails('note', event.target.value)}
                value={quoteDetails.note}
              />
            </label>
          </div>
          </form>
        </SectionCard>
        <SectionCard
          title="FCL zending"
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
            disabled={!hasLoadedSurcharges}
            label="Dieseltoeslag (%)"
            name="dieselPercentage"
            onBlur={() => setDieselInput(toSurchargeInputValue(dieselInput))}
            onChange={(event) => updateDieselPercentage(event.target.value)}
            placeholder="0"
            value={dieselInput ?? dieselPercentage}
          />
          <NumberInput
            label={isImport ? "Zeevracht per container (" + (extras.currency || "EUR") + ")" : "Zeevracht (€)"}
            name="oceanFreight"
            onChange={(event) => setOceanFreight(event.target.value)}
            placeholder="0,00"
            value={oceanFreight}
          />

          {isImport && (
            <>
              <SelectField label="THC-rederij" name="thcCarrier" value={thcCarrier}
                options={[{ value: '', label: 'Geen THC' }, ...shippingLines]}
                onChange={event => { setThcCarrier(event.target.value); setSavedThc(undefined); }} />
              {thcCarrier && <label className="field"><span>THC per container</span>
                <output>{thcAmount === undefined ? thcError || 'Tarief instellen bij Instellingen' : formatCurrency(thcAmount)}</output>
              </label>}
            </>
          )}
          <div className="checkbox-group" aria-label="FCL opties">
            <Checkbox
              checked={customsSelected}
              label={`${isImport ? 'Inklaring' : 'Uitklaring'} (${formatCurrency(
                isImport ? customsFees.importClearance : customsFees.exportClearance,
              )})`}
              name={isImport ? 'customsImport' : 'customsExport'}
              onChange={(event) => setCustomsSelected(event.target.checked)}
            />
            <Checkbox
              checked={gensetSelected}
              label={`Genset (${formatCurrency(jgtFixedSurcharges.defaultGenset)})`}
              name="genset"
              onChange={(event) => setGensetSelected(event.target.checked)}
            />
            <Checkbox
              checked={adrSelected}
              label={`ADR (${formatCurrency(jgtFixedSurcharges.defaultAdr)})`}
              name="adr"
              onChange={(event) => setAdrSelected(event.target.checked)}
            />
          </div>
          </form>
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
            <button className="pdf-action secondary" disabled={savingQuote} onClick={() => void saveQuote()} type="button">
              Offerte opslaan
            </button>
            <div className="pdf-download-actions">
              <button className="pdf-action secondary" disabled={savingQuote} onClick={() => void saveQuote('nl')} type="button">Download PDF (NL)</button>
              <button className="pdf-action secondary" disabled={savingQuote} onClick={() => void saveQuote('en')} type="button">Download PDF (EN)</button>
            </div>
            {saveQuoteStatus ? <p className="settings-status quote-save-message">{saveQuoteStatus}</p> : null}
            {saveQuoteError ? <p className="settings-error quote-save-message">{saveQuoteError}</p> : null}
          </>
        }
        quoteNumber={quoteNumber}
        rows={[
          ...costRows.flatMap(([section, rows, subtotal]) => [
            ...rows.map(([label, amount]) => ({section, label, value: label === 'THC' && missingThc ? 'Tarief ontbreekt' : formatCurrency(amount)})),
            {section, label: section.startsWith('Zeevracht') ? 'Totaal zeevracht' : 'Totaal ' + section.toLowerCase(), value: hasRate ? formatCurrency(subtotal) : '-', emphasis: true},
          ]),
          ...(!isImport ? shipmentRows.map(row => ({...row, section: 'Zending'})) : []),
        ]}
        commercialSummary={<CommercialSummary
          marginPercentage={hasManualSales ? effectiveMargin.toFixed(2) : marginPercentage}
          salesPrice={manualSales ?? (hasRate ? salesPrice.toFixed(2) : '')}
          profit={hasRate ? formatCurrency(profit) : '-'}
          updateMarginPercentage={value => { setManualSales(undefined); setMarginPercentage(value); }}
          updateSalesPrice={setManualSales}
        />}
        title="FCL overzicht"
        totalPurchase={hasRate ? formatCurrency(calculation.totalPurchase) : '-'}
      />
    </div>
  );
}
