export const VEHICLE_PASSENGER_CAPACITY: Record<string, number> = {
  SEDAN: 3,
  SUV: 6,
  VAN_10: 10,
  VAN_14: 14,
} as const;

export const VEHICLE_LUGGAGE_CAPACITY: Record<string, number> = {
  SEDAN: 3,
  SUV: 7,
  VAN_10: 10,
  VAN_14: 20,
} as const;

// Maximum luggage allowed across entire fleet
export const MAX_LUGGAGE_LIMIT = 20;

// Maximum passengers allowed across entire fleet
export const MAX_PASSENGER_LIMIT = 14;

/**
 * Error Messages - Client-specified exact wording
 */
export const CAPACITY_ERROR_MESSAGES = {
  // Hard stop message for 20+ luggage - EXACT wording from client
  LUGGAGE_HARD_STOP:
    "Maximum luggage capacity exceeded. A.B.E. provides executive transportation for up to 20 large suitcases. Your request exceeds our fleet's maximum capacity.",

  // Dynamic messages for capacity violations
  PASSENGER_EXCEEDS_VEHICLE: (vehicleType: string, maxPassengers: number) =>
    `Maximum ${maxPassengers} passengers for ${getVehicleDisplayName(vehicleType)}. Please select an Executive ${getSuggestedVehicle(maxPassengers, 'passenger')} for larger groups.`,

  LUGGAGE_EXCEEDS_VEHICLE: (vehicleType: string, maxLuggage: number) =>
    `Maximum ${maxLuggage} large suitcases for ${getVehicleDisplayName(vehicleType)}. Please select a larger vehicle.`,

  // General validation message
  CAPACITY_VALIDATION_FAILED:
    'The selected vehicle cannot accommodate your passenger and luggage requirements. Please select a larger vehicle.',
} as const;

/**
 * Vehicle Display Names for user-friendly messages
 */
export const VEHICLE_DISPLAY_NAMES: Record<string, string> = {
  SEDAN: 'Executive Sedan',
  SUV: 'Executive SUV',
  VAN_10: 'Executive Van',
  VAN_14: 'Executive Van XL',
} as const;

/**
 * Helper function to get vehicle display name
 */
export function getVehicleDisplayName(vehicleType: string): string {
  return VEHICLE_DISPLAY_NAMES[vehicleType] || vehicleType;
}

/**
 * Helper function to suggest a larger vehicle
 */
export function getSuggestedVehicle(
  currentCapacity: number,
  type: 'passenger' | 'luggage',
): string {
  if (type === 'passenger') {
    if (currentCapacity < 6) return 'SUV';
    if (currentCapacity < 10) return 'Van';
    return 'Van XL';
  } else {
    if (currentCapacity < 7) return 'SUV';
    if (currentCapacity < 10) return 'Van';
    return 'Van XL';
  }
}

/**
 * Get all vehicles that can accommodate the given counts
 */
export function getAvailableVehiclesForCapacity(
  passengerCount?: number,
  luggageCount?: number,
): string[] {
  const vehicleTypes = Object.keys(VEHICLE_PASSENGER_CAPACITY);

  return vehicleTypes.filter((vehicleType) => {
    const maxPassengers = VEHICLE_PASSENGER_CAPACITY[vehicleType];
    const maxLuggage = VEHICLE_LUGGAGE_CAPACITY[vehicleType];

    const passengersOk = !passengerCount || passengerCount <= maxPassengers;
    const luggageOk = !luggageCount || luggageCount <= maxLuggage;

    return passengersOk && luggageOk;
  });
}

/**
 * Validate capacity and return detailed result
 */
export interface CapacityValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
  availableVehicles: string[];
}

export function validateCapacity(
  vehicleType: string,
  passengerCount?: number,
  luggageCount?: number,
): CapacityValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // Hard stop for 20+ luggage
  if (luggageCount && luggageCount > MAX_LUGGAGE_LIMIT) {
    return {
      isValid: false,
      errors: [CAPACITY_ERROR_MESSAGES.LUGGAGE_HARD_STOP],
      warnings: [],
      availableVehicles: [],
    };
  }

  // Hard stop for 14+ passengers
  if (passengerCount && passengerCount > MAX_PASSENGER_LIMIT) {
    return {
      isValid: false,
      errors: [
        `Maximum ${MAX_PASSENGER_LIMIT} passengers allowed. Your request exceeds our fleet's maximum capacity.`,
      ],
      warnings: [],
      availableVehicles: [],
    };
  }

  // Get available vehicles
  const availableVehicles = getAvailableVehiclesForCapacity(
    passengerCount,
    luggageCount,
  );

  // Check if selected vehicle is valid
  if (vehicleType && !availableVehicles.includes(vehicleType)) {
    const maxPassengers = VEHICLE_PASSENGER_CAPACITY[vehicleType];
    const maxLuggage = VEHICLE_LUGGAGE_CAPACITY[vehicleType];

    if (passengerCount && passengerCount > maxPassengers) {
      errors.push(
        CAPACITY_ERROR_MESSAGES.PASSENGER_EXCEEDS_VEHICLE(
          vehicleType,
          maxPassengers,
        ),
      );
    }

    if (luggageCount && luggageCount > maxLuggage) {
      errors.push(
        CAPACITY_ERROR_MESSAGES.LUGGAGE_EXCEEDS_VEHICLE(
          vehicleType,
          maxLuggage,
        ),
      );
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
    availableVehicles,
  };
}
