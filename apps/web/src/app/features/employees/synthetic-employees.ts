import type { EmployeeDto } from '@emp/shared';

/**
 * SYNTHETIC DATA ONLY (ARCHITECTURE.md Q18). Obviously fake names; no real people. Stands in for data
 * loaded by HR uploads until the Phase 8B gate.
 */
export const SYNTHETIC_EMPLOYEES: readonly EmployeeDto[] = [
  { employeeId: 'SYN-0001', firstName: 'Alpha', lastName: 'Example', salary: 72000, hireDate: '2014-03-17', preferredName: 'Al', nextReviewDate: '2027-03-17' },
  { employeeId: 'SYN-0002', firstName: 'Bravo', lastName: 'Placeholder', salary: 88500.5, hireDate: '2016-07-01', preferredName: null, nextReviewDate: '2027-07-01' },
  { employeeId: 'SYN-0003', firstName: 'Charlie', lastName: 'Testperson', salary: 64250, hireDate: '2019-11-04', preferredName: 'Chaz', nextReviewDate: null },
  { employeeId: 'SYN-0004', firstName: 'Delta', lastName: 'Sampleton', salary: 101000, hireDate: '2012-01-09', preferredName: null, nextReviewDate: '2027-01-09' },
  { employeeId: 'SYN-0005', firstName: 'Echo', lastName: 'Fakename', salary: 57800, hireDate: '2021-05-24', preferredName: null, nextReviewDate: '2027-05-24' },
  { employeeId: 'SYN-0006', firstName: 'Foxtrot', lastName: 'Mockington', salary: 93300, hireDate: '2015-09-14', preferredName: 'Fox', nextReviewDate: '2026-12-15' },
  { employeeId: 'SYN-0007', firstName: 'Golf', lastName: 'Dummyson', salary: 69900, hireDate: '2018-02-26', preferredName: null, nextReviewDate: '2027-02-26' },
  { employeeId: 'SYN-0008', firstName: 'Hotel', lastName: 'Fixture', salary: 125000, hireDate: '2010-06-07', preferredName: null, nextReviewDate: '2027-06-07' },
  { employeeId: 'SYN-0009', firstName: 'India', lastName: 'Synthetic', salary: 78400, hireDate: '2020-10-12', preferredName: 'Indy', nextReviewDate: '2027-10-12' },
  { employeeId: 'SYN-0010', firstName: 'Juliet', lastName: 'Demo-Record', salary: 84150.75, hireDate: '2017-04-03', preferredName: null, nextReviewDate: null },
  { employeeId: 'SYN-0011', firstName: 'Kilo', lastName: 'Example', salary: 61000, hireDate: '2022-08-29', preferredName: null, nextReviewDate: '2027-08-29' },
  { employeeId: 'SYN-0012', firstName: 'Lima', lastName: 'Placeholder', salary: 97250, hireDate: '2013-12-02', preferredName: 'Lee', nextReviewDate: '2027-12-02' },
  { employeeId: 'SYN-0013', firstName: 'Mike', lastName: 'Testperson', salary: 55500, hireDate: '2023-03-20', preferredName: null, nextReviewDate: '2027-03-20' },
  { employeeId: 'SYN-0014', firstName: 'November', lastName: 'Sampleton', salary: 110400, hireDate: '2011-10-31', preferredName: 'Nova', nextReviewDate: '2027-10-31' },
  { employeeId: 'SYN-0015', firstName: 'Oscar', lastName: 'Fakename', salary: 73600, hireDate: '2019-01-14', preferredName: null, nextReviewDate: '2027-01-14' },
  { employeeId: 'SYN-0016', firstName: 'Papa', lastName: 'Mockington', salary: 66750, hireDate: '2020-06-08', preferredName: null, nextReviewDate: '2027-06-08' },
  { employeeId: 'SYN-0017', firstName: 'Quebec', lastName: 'Dummyson', salary: 89900, hireDate: '2016-11-21', preferredName: 'Q', nextReviewDate: '2027-11-21' },
  { employeeId: 'SYN-0018', firstName: 'Romeo', lastName: 'Fixture', salary: 132500, hireDate: '2009-04-27', preferredName: null, nextReviewDate: '2027-04-27' },
  { employeeId: 'SYN-0019', firstName: 'Sierra', lastName: 'Synthetic', salary: 59900, hireDate: '2024-09-16', preferredName: null, nextReviewDate: '2027-09-16' },
  { employeeId: 'SYN-0020', firstName: 'Tango', lastName: 'Demo-Record', salary: 81000, hireDate: '2025-02-03', preferredName: 'T', nextReviewDate: '2027-02-03' },
];
